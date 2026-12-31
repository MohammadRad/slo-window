# SLO Window

Review an availability incident from a CSV export, even when your monitoring dashboard is unavailable. This Node.js CLI checks two pairs of time windows, calculates the remaining error budget and produces a self-contained HTML report or structured JSON.

## Reproduce an incident

Use Node.js 22 or 24. No package installation, network access or credentials are required. Run from the repository root.

```sh
node --test
node cli.js sample.csv --html > report.html
node cli.js sample.csv > report.json
node cli.js sample.csv --target 99.9 --check
```

Open report.html locally. The last command deliberately exits 1 on the synthetic six-hour fixture. Of 720,000 requests, 4,134 failed. A 99.9% target permits 720 errors for that traffic, leaving the sample 3,414 over budget.

| Check | Short window | Long window | Threshold | Result |
| --- | ---: | ---: | ---: | --- |
| Fast | 5 min · 31× | 60 min · 20.875× | 14.4× | ALERT |
| Slow | 30 min · 27.5× | 360 min · 5.742× | 6× | OK |

The short slow-burn window alone would have triggered. Requiring both windows separates a recent spike from a sustained problem. The report charts the final six hours in 15-minute groups.

## Export contract

Provide a regular UTF-8 file up to 1 MiB. This input excerpt illustrates the exact unquoted format.

```csv
start_utc,requests,errors
2026-01-01T00:00:00.000Z,10000,1
2026-01-01T00:05:00.000Z,10000,1
```

- Supply 72–8,640 consecutive five-minute buckets (6 hours to 30 days), oldest first. Use UTC ISO timestamps with milliseconds as shown. Each timestamp starts a complete, half-open bucket. The final bucket sets the evaluation time. Check export freshness upstream.
- Aggregate one service and one traffic population. Export interval counts, excluding cumulative counter values. Define failed requests consistently and include them in the request total.
- Use canonical integers from 0 to 999,999,999 per count. For known idle periods use 0,0. Missing buckets are rejected to prevent gaps from silently passing.
- Set the target as a percentage from 1 through 99.9999 with up to four decimal places. Default 99.9.

## Policy and integration

Burn is the sum of errors divided by the sum of requests, divided again by the allowed error fraction. A rate of 1× consumes the budget at the target rate. The budget covers exactly the supplied traffic. Remaining errors equal the floor of allowed errors minus observed errors. Rates are displayed with rounding. Threshold decisions use integer cross multiplication.

Each pair alerts when both rates meet or exceed its threshold. An empty traffic window gives its pair UNKNOWN. An ALERT takes precedence over UNKNOWN, then OK. The overall status reflects recent burn, so it can be OK while the full period is still over budget. The fixed thresholds are example operational policy. Validate them against your own traffic and incident costs.

| Exit | Meaning |
| --- | --- |
| 0 | Report generated, or OK in check mode |
| 1 | ALERT with --check |
| 2 | Invalid input, arguments or read failure |
| 3 | UNKNOWN with --check |

Use JSON fields `state`, `period.remaining`, `checks` and `history` for automation. No external notifications or deployment actions are performed. The HTML has no scripts or remote assets. Keep operational reports and private exports out of source control. The bundled CSV contains synthetic counts only.

The GitHub Actions workflow runs the test suite on Node 22 and 24 and checks the sample alert exit code. This tool evaluates request availability only. It cannot infer missing telemetry, latency or the cause of an incident.
