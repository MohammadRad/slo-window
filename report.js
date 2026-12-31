const format = (v, suffix) => v === null ? 'No traffic' : v.toFixed(3) + suffix;

// Only timestamps produced by Date, numeric values and fixed labels enter markup.
export function render({ target, state, end, hours, period, checks, history }) {
  const peak = Math.max(1, ...history.map(p => p.burn ?? 0));
  const chart = history.map(p => {
    const height = p.burn === null ? 0 : 100 * p.burn / peak;
    const label = p.at.slice(11, 16) + ' UTC · ' + format(p.burn, '×');
    return `<div title="${label}" aria-label="${label}" role="img"
      style="height:${height}%;background:${p.burn === null ? '#97a1ae' : p.burn > 1 ? '#c7472c' : '#00796c'}"></div>`;
  }).join('');
  const cards = checks.map(c => `<section>
    <strong class="${c.state}">${c.state}</strong><h2>${c.name} burn</h2>
    <p>Threshold ≥ ${c.rate}× in both windows</p>
    ${c.pair.map(p => `<div class="line"><span>${p.minutes} min</span><b>${format(p.burn, '×')}</b></div>`).join('')}
    </section>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Availability review · ${state}</title>
<style>
*{box-sizing:border-box}body{font:16px/1.5 system-ui;color:#172d39;background:#f3f5f4;margin:0}
main{width:min(920px,94%);margin:5vh auto}header,section{padding:clamp(16px,3vw,32px);border-radius:16px}
header{background:#132f3d;color:white}header p{color:#c6d9e3}h1,h2,p{margin:0 0 12px}
h1{font-size:clamp(24px,4vw,36px)}h2{font-size:20px}p,small{color:#516677}
strong{float:right;padding:4px 10px;border-radius:6px;letter-spacing:1px;font-size:13px}
.ALERT{background:#ffdfd4;color:#942a15}.OK{background:#c9f8e9;color:#025247}.UNKNOWN{background:#fff2c2;color:#684300}
section{background:white;border:1px solid #dae1e2;margin-top:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:0 16px}
.line,.bars{display:flex;justify-content:space-between;gap:6px}.line{padding-top:8px;flex-wrap:wrap}
.bars{align-items:end;height:155px;border-bottom:1px solid #bacbd0;background:linear-gradient(#fff,#f3f6f7)}
.bars div{flex:1;min-height:3px;border-radius:4px 4px 0 0}b{font-variant-numeric:tabular-nums}
</style><main><header><strong class="${state}">${state}</strong><h1>Availability review</h1>
<p>Target ${target}% · Window ends ${end.slice(0,16).replace('T',' ')} UTC</p>
<div class="line"><b>${format(period.availability,'%')} observed</b><span>${period.errors} errors / ${period.requests} requests</span></div>
<div class="line"><span>Error budget over ${Number(hours.toFixed(2))} h</span>
<b>${Math.abs(period.remaining)} errors ${period.remaining < 0 ? 'over budget' : 'remaining'}</b></div></header>
<div class="grid">${cards}</div><section><h2>Burn rate · last six hours</h2>
<p>15-minute intervals · Red above 1× · Teal within target · Gray for no traffic</p>
<div class="bars">${chart}</div><div class="line"><small>${history[0].at.slice(11,16)} UTC</small>
<small>Scale 0–${peak.toFixed(2)}×</small><small>${end.slice(11,16)} UTC</small></div></section>
</main></html>`;
}
