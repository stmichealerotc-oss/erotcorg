const assert = require('assert');
const { buildDateQuery, parseDateValue } = require('./utils/dateRange');

const query = buildDateQuery('2026-01-01', '2026-02-01');
assert.strictEqual(query.$gte.toISOString(), '2026-01-01T00:00:00.000Z');
assert.strictEqual(query.$lt.toISOString(), '2026-02-02T00:00:00.000Z');

const includes = date => date >= query.$gte && date < query.$lt;
assert(includes(new Date('2026-01-01T00:00:00.000Z')), 'includes the start date');
assert(includes(new Date('2026-02-01T23:59:59.999Z')), 'includes the full end date');
assert(!includes(new Date('2026-02-02T00:00:00.000Z')), 'excludes the following date');

assert.strictEqual(parseDateValue('01/02/2026').toISOString(), '2026-02-01T00:00:00.000Z');
assert.strictEqual(parseDateValue('2026-02-30'), null);
