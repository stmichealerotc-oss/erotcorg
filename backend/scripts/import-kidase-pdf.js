const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const LiturgicalBook = require('../models/LiturgicalBook');
const LiturgicalBlock = require('../models/LiturgicalBlock');
const templatePath = path.join(__dirname, 'kidase-pdf-import-template.json');
const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const replaceExisting = args.has('--replace-existing');
const WRITE_BATCH_SIZE = 5;
const MAX_RATE_LIMIT_RETRIES = 8;

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function retryOnRateLimit(operation, label) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const rateLimited = error.code === 16500 || /TooManyRequests|Request rate is large/.test(error.message);
      if (!rateLimited || attempt >= MAX_RATE_LIMIT_RETRIES) throw error;

      const retryAfter = Number((error.message.match(/RetryAfterMs=(\d+)/) || [])[1]) || 0;
      const waitMs = Math.max(retryAfter, 100 * (attempt + 1));
      console.warn(`${label} was rate-limited; retrying in ${waitMs}ms (${attempt + 1}/${MAX_RATE_LIMIT_RETRIES}).`);
      await delay(waitMs);
    }
  }
}

function validateTemplate() {
  if (!Array.isArray(template.books) || template.books.length !== 2) {
    throw new Error('Import template must contain exactly the Sirate and Apostles books');
  }

  for (const book of template.books) {
    if (!book.title || !Array.isArray(book.blocks) || book.blocks.length === 0) {
      throw new Error(`Invalid book template: ${book.key || 'unknown'}`);
    }

    const ordersBySection = new Map();
    for (const block of book.blocks) {
      if (!block.sectionId || !Number.isInteger(block.order) || block.order < 1 ||
          !block.translations || Object.keys(block.translations).length === 0) {
        throw new Error(`Invalid block in ${book.title} at order ${block.order}`);
      }
      if (Object.values(block.translations).some(text => typeof text !== 'string')) {
        throw new Error(`Invalid translation in ${book.title} at order ${block.order}`);
      }
      if (Object.values(block.translations).some(text => /(?:^|\n)\s*\d{1,3}\s*(?:\n|$)/.test(text))) {
        throw new Error(`Standalone page number remains in ${book.title} at order ${block.order}`);
      }
      const orders = ordersBySection.get(block.sectionId) || new Set();
      if (orders.has(block.order)) {
        throw new Error(`Duplicate order ${block.order} in section ${block.sectionId}`);
      }
      orders.add(block.order);
      ordersBySection.set(block.sectionId, orders);
    }

    for (const [sectionId, orders] of ordersBySection) {
      const sorted = [...orders].sort((a, b) => a - b);
      if (sorted.some((order, index) => order !== index + 1)) {
        throw new Error(`Orders are not continuous in ${book.title} / ${sectionId}`);
      }
    }
  }
}

function printPlan() {
  console.log('Kidase PDF import plan (no database changes):');
  for (const book of template.books) {
    const sectionSummary = Object.entries(book.sectionCounts)
      .map(([section, count]) => `${section}: ${count}`)
      .join(', ');
    console.log(`- ${book.title}: ${book.blocks.length} draft blocks (${sectionSummary})`);
    console.log(`  ${book.incompleteLanguageBlocks} blocks need language/content review.`);
  }
}

async function applyTemplate() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI or MONGO_URI is required for --apply');

  await mongoose.connect(uri, {
    dbName: 'church_db',
    retryWrites: false,
    tls: true,
    family: 4,
    serverSelectionTimeoutMS: 30000
  });

  const targets = [];
  for (const data of template.books) {
    const matches = await LiturgicalBook.find({ title: data.title });
    if (matches.length > 1) {
      throw new Error(`Multiple books match "${data.title}"; resolve the duplicate before importing`);
    }
    const book = matches[0] || null;
    const existingBlockCount = book
      ? await LiturgicalBlock.countDocuments({ bookId: book._id.toString() })
      : 0;
    if (existingBlockCount > 0 && !replaceExisting) {
      throw new Error(
        `"${data.title}" already has ${existingBlockCount} blocks. Re-run with --replace-existing to replace its content.`
      );
    }
    targets.push({ data, book, existingBlockCount });
  }

  console.log('Applying reviewed-draft import:');
  for (const { data, existingBlockCount } of targets) {
    console.log(`- ${data.title}: ${data.blocks.length} blocks; ${existingBlockCount} existing blocks will be replaced; status will be draft.`);
  }

  for (const { data, book: existingBook } of targets) {
    const bookFields = {
      title: data.title,
      titleGez: data.titleGez,
      titleTi: data.titleTi,
      description: 'Recovered from the supplied PDF. Language grouping and text require volunteer review.',
      category: data.category,
      type: data.type,
      tradition: data.tradition,
      languages: data.languages,
      status: 'draft',
      featured: false,
      tags: ['pdf-recovery', 'volunteer-review'],
      updatedAt: new Date()
    };

    let book;
    if (existingBook) {
      book = await retryOnRateLimit(() => LiturgicalBook.findByIdAndUpdate(
        existingBook._id,
        { $set: bookFields },
        { new: true, runValidators: true }
      ), `Updating ${data.title}`);
    } else {
      book = await retryOnRateLimit(
        () => LiturgicalBook.create({ ...bookFields, createdBy: 'system' }),
        `Creating ${data.title}`
      );
    }
    if (!book) throw new Error(`Could not create or update "${data.title}"`);

    const bookId = book._id.toString();
    const blocks = data.blocks.map(block => ({
      blockId: `kidase-pdf-${data.key}-${block.sectionId}-${block.order}`,
      bookId,
      sectionId: block.sectionId,
      subtitle: block.subtitle || '',
      order: block.order,
      type: block.type,
      role: block.role || '',
      translations: block.translations,
      isRubric: Boolean(block.isRubric),
      isResponsive: Boolean(block.isResponsive),
      metadata: block.metadata || {},
      updatedAt: new Date()
    }));

    const operations = blocks.map(block => ({
      updateOne: {
        filter: { blockId: block.blockId },
        update: {
          $set: block,
          $setOnInsert: { createdAt: new Date() }
        },
        upsert: true
      }
    }));

    for (let i = 0; i < operations.length; i += WRITE_BATCH_SIZE) {
      const batch = operations.slice(i, i + WRITE_BATCH_SIZE);
      await retryOnRateLimit(
        () => LiturgicalBlock.bulkWrite(batch, { ordered: true }),
        `Writing ${data.title} blocks ${i + 1}-${Math.min(i + batch.length, operations.length)}`
      );
    }

    const expectedIds = blocks.map(block => block.blockId);
    await retryOnRateLimit(
      () => LiturgicalBlock.deleteMany({ bookId, blockId: { $nin: expectedIds } }),
      `Removing replaced blocks from ${data.title}`
    );

    const blockCount = await LiturgicalBlock.countDocuments({ bookId });
    await retryOnRateLimit(
      () => LiturgicalBook.findByIdAndUpdate(bookId, { blockCount, updatedAt: new Date() }),
      `Updating block count for ${data.title}`
    );
    console.log(`  Imported ${blockCount} draft blocks for ${data.title} (${bookId}).`);
  }
}

async function main() {
  if (replaceExisting && !apply) {
    throw new Error('--replace-existing can only be used together with --apply');
  }
  validateTemplate();
  printPlan();

  if (!apply) {
    console.log('\nDry run only. No database connection was opened.');
    console.log('After authorization, use --apply; add --replace-existing only to replace existing blocks.');
    return;
  }

  try {
    await applyTemplate();
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('Kidase import failed:', error.message);
  process.exitCode = 1;
});
