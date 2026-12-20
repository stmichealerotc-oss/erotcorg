require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const template = require('./gtsawie-english-template.json');

const BOOK_ID = '6a9e555a1bb1f932d6b8f3f9';
const GEZ_NUMS = [
  '፩','፪','፫','፬','፭','፮','፯','፰','፱','፲',
  '፲፩','፲፪','፲፫','፲፬','፲፭','፲፮','፲፯','፲፰','፲፱','፳',
  '፳፩','፳፪','፳፫','፳፬','፳፭','፳፮','፳፯','፳፰','፳፱','፴',
];

function parseStructuredTranslation(value) {
  if (typeof value === 'string') return JSON.parse(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  throw new Error('Existing Ge’ez translation is missing or invalid');
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: 'church_db',
    retryWrites: false,
    tls: true,
    family: 4,
    serverSelectionTimeoutMS: 30000,
  });

  const collection = mongoose.connection.collection('liturgical_blocks');
  let updated = 0;

  for (const [month, days] of Object.entries(template.months)) {
    for (const [dayText, fields] of Object.entries(days)) {
      const english = Object.fromEntries(
        Object.entries(fields).filter(([, text]) => typeof text === 'string' && text.trim())
      );
      if (Object.keys(english).length === 0) continue;

      const day = Number(dayText);
      const blockId = `gtsawie-${month}-d${String(day).padStart(2, '0')}`;
      const block = await collection.findOne({ blockId, bookId: BOOK_ID });
      if (!block) throw new Error(`Gtsawie block not found: ${blockId}`);

      const update = {
        'translations.en': JSON.stringify(english),
        updatedAt: new Date(),
      };

      if (month === 'መስከረም' && day === 1 && typeof block.translations?.gez === 'string') {
        const gez = parseStructuredTranslation(block.translations.gez);
        const qidatPsalm = gez.misbak_qidat;
        if (typeof qidatPsalm === 'string' && qidatPsalm.includes('መዝሙር 30:15-16')) {
          gez.misbak_qidat = qidatPsalm.replace('መዝሙር 30:15-16', 'መዝሙር 141:6-7');
          update['translations.gez'] = JSON.stringify(gez);
        } else if (typeof qidatPsalm === 'string' && qidatPsalm.includes('መዝሙር 141:7')) {
          gez.misbak_qidat = qidatPsalm.replace('መዝሙር 141:7', 'መዝሙር 141:6-7');
          update['translations.gez'] = JSON.stringify(gez);
        } else if (typeof qidatPsalm === 'string' && !qidatPsalm.includes('መዝሙር 141:6-7')) {
          console.warn(`Keeping existing Ge’ez Psalm reference for ${blockId}; it differs from the expected old reference.`);
        }
      }

      const result = await collection.updateOne(
        { _id: block._id, blockId, bookId: BOOK_ID },
        { $set: update }
      );
      if (result.matchedCount !== 1) throw new Error(`Could not update Gtsawie block: ${blockId}`);
      updated++;
    }
  }

  console.log(`Applied English translations to ${updated} Gtsawie day block(s).`);
}

main()
  .catch(error => {
    console.error('Could not apply Gtsawie English translations:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
