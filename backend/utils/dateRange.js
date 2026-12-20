function parseDateValue(value) {
  if (!value) return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const slashDateMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (isoDateMatch || slashDateMatch) {
    const year = Number(isoDateMatch ? isoDateMatch[1] : slashDateMatch[3]);
    const month = Number(isoDateMatch ? isoDateMatch[2] : slashDateMatch[2]);
    const day = Number(isoDateMatch ? isoDateMatch[3] : slashDateMatch[1]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (parsed.getUTCFullYear() === year
      && parsed.getUTCMonth() === month - 1
      && parsed.getUTCDate() === day) {
      return parsed;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function buildDateQuery(fromDate, toDate) {
  const query = {};
  const parsedFromDate = parseDateValue(fromDate);
  const parsedToDate = parseDateValue(toDate);

  if (parsedFromDate) query.$gte = parsedFromDate;
  if (parsedToDate) {
    query.$lt = new Date(Date.UTC(
      parsedToDate.getUTCFullYear(),
      parsedToDate.getUTCMonth(),
      parsedToDate.getUTCDate() + 1
    ));
  }

  return Object.keys(query).length ? query : null;
}

module.exports = { parseDateValue, buildDateQuery };
