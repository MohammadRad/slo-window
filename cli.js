import { readFileSync, statSync } from 'node:fs';
import { analyze } from './budget.js';
import { render } from './report.js';

function run([file, ...args]) {
  const usage = 'node cli.js FILE [--target PERCENT] [--html] [--check]';
  if (file === '--help') {
    console.log(usage);
    return 0;
  }
  if (!file || file.startsWith('-')) throw Error(usage);
  let target;
  const seen = new Set();
  while (args.length) {
    const flag = args.shift();
    if (seen.has(flag)) throw Error(usage);
    seen.add(flag);
    if (flag === '--target' && args.length) target = args.shift();
    else if (!['--html', '--check'].includes(flag)) throw Error(usage);
  }
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 1048576) throw Error('expected regular file up to 1 MiB');
  const data = analyze(readFileSync(file, 'utf8'), target);
  console.log(seen.has('--html') ? render(data) : JSON.stringify(data, null, 2));
  if (!seen.has('--check') || data.state === 'OK') return 0;
  return data.state === 'ALERT' ? 1 : 3;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  console.error(error.code || error.message);
  process.exitCode = 2;
}
