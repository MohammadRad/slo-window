// Fixed 5-minute UTC buckets. All decisions use integers before display rounding.
const step = 300_000;
const windows = [
  { name: 'Fast', short: 1, long: 12, rate: 14.4 },
  { name: 'Slow', short: 6, long: 72, rate: 6 }
];

function count(value) {
  if (!/^(0|[1-9]\d{0,8})$/.test(value)) throw Error('invalid request count');
  return Number(value);
}

export function parse(text) {
  const [header, ...lines] = text.trimEnd().split(/\r?\n/);
  if (header !== 'start_utc,requests,errors') throw Error('unexpected CSV header');
  if (lines.length < 72 || lines.length > 8640) throw Error('expected 6 hours to 30 days of data');
  let previous;
  return lines.map((line, i) => {
    try {
      const fields = line.split(',');
      if (fields.length !== 3) throw Error('expected three fields');
      const [stamp, total, failed] = fields;
      const start = Date.parse(stamp);
      if (!Number.isFinite(start) || new Date(start).toISOString() !== stamp ||
          start % step !== 0) throw Error('invalid or unaligned UTC timestamp');
      if (previous !== undefined && start !== previous + step) throw Error('gap, duplicate or disorder');
      previous = start;
      const requests = count(total);
      const errors = count(failed);
      if (errors > requests) throw Error('errors exceed requests');
      return { start, requests, errors };
    } catch (error) {
      throw Error('CSV line ' + (i + 2) + ': ' + error.message);
    }
  });
}

function stats(rows, allowance) {
  const requests = rows.reduce((sum, r) => sum + r.requests, 0);
  const errors = rows.reduce((sum, r) => sum + r.errors, 0);
  const allowed = Number(BigInt(requests) * BigInt(allowance) / 1000000n);
  return {
    requests, errors, remaining: allowed - errors,
    burn: requests ? errors / requests * 1e6 / allowance : null,
    availability: requests ? 100 * (requests - errors) / requests : null
  };
}

function crosses(point, rate) {
  if (!point.requests) return false;
  return BigInt(point.errors) * 10000000n >= BigInt(point.requests) * BigInt(rate);
}

export function analyze(text, target = '99.9') {
  if (!/^[1-9]\d?(?:\.\d{1,4})?$/.test(target)) throw Error('target must be 1–99.9999 percent');
  const allowance = 1000000 - Math.round(Number(target) * 10000);
  const rows = parse(text);
  const end = rows.at(-1).start + step;
  const checks = windows.map(({ name, short, long, rate }) => {
    const pair = [short, long].map(n => ({ minutes: n * 5, ...stats(rows.slice(-n), allowance) }));
    const limit = Math.round(rate * 10) * allowance;
    const state = pair.some(p => !p.requests) ? 'UNKNOWN'
      : pair.every(p => crosses(p, limit)) ? 'ALERT' : 'OK';
    return { name, rate, pair, state };
  });
  const state = ['ALERT', 'UNKNOWN', 'OK'].find(s => checks.some(c => c.state === s));
  const history = [];
  for (let n = 72; n > 0; n -= 3) {
    const i = rows.length - n;
    history.push({ at: new Date(rows[i].start).toISOString(), ...stats(rows.slice(i, i + 3), allowance) });
  }
  return { target: Number(target), state, end: new Date(end).toISOString(),
    hours: rows.length / 12, period: stats(rows, allowance), checks, history };
}
