# College Savings Planner

A full-stack planning tool that answers one question honestly: **are you saving enough for college, and if not, what monthly amount closes the gap?** It projects the future cost of college — today's annual cost inflated to the start age *and through each college year* — then projects savings growth month by month (current balance + monthly contributions with an annual step-up) and compares the two against a target coverage share.

Built by **Venkata Lakshmi Kothapalli** (United States) — contact: vlakshmik1106@gmail.com

> **Sample data only.** All figures are invented for learning, with assumed inflation and return rates. This is an illustrative estimate, not financial advice and not a guarantee of future costs or returns.

## Default example

Child age 6, college at 18 (12 years away), $28,000/year in today's dollars, 4% cost inflation, $12,000 already saved, $300/month rising 3% per year, 6% assumed return, 75% coverage target, $10,000 other funding (grants/family):

| Measure | Value |
|---|---|
| First-year cost at age 18 | $44,829 |
| Total future cost (4 years) | **$190,364** (vs $112,000 in today's dollars) |
| Savings target (75% coverage − $10,000 other funding) | $132,773 |
| Projected savings at college start | $96,434 ($51,091 contributed, $33,342 growth) |
| Gap | **$36,340 — 72.6% funded, status: behind** |
| Required monthly contribution | **$450.82/month** (starting amount, +3%/yr step-up) — $150.82 more than now |

Coverage comparison: pre-funding 50% is already on track ($253.31/month required); 100% needs $648.33/month. Sensitivity shows cost inflation is the biggest lever: +2% inflation widens the gap to about $78,421, while +$100/month narrows it to about $12,244. Starting one year later widens the gap to about $41,136 — time is the other lever.

## Features

- **Future-cost projection** per college year, with inflation compounding to the start age and through every year of college (not frozen at the first year).
- **Month-by-month savings simulation**: effective monthly rate from the annual return, contributions at month end, annual step-up, yearly balance curve.
- **Coverage target**: pre-fund 50/75/100% (or any 1–100%) of total future cost, less other funding such as grants or family help.
- **Funded ratio + status band** (on-track ≥100%, close ≥80%, behind ≥50%, at-risk <50%).
- **Exact required monthly contribution** found by binary search over the simulation — the smallest whole-cent amount that reaches the target, so one cent less provably falls short. Honestly returns "lump sum needed" when college starts now, and $0 when already funded.
- **Coverage-level comparison** (50/75/100%) and **one-variable sensitivity**: return ±2%, cost inflation +2%, +$50/+$100 per month, starting one year later.
- **Plain-language warnings**: college starting now, zero contribution with a gap, return below cost inflation, other funding exceeding the target, contribution below the required amount.
- **Saved scenarios** via REST API (in-memory store, resets on restart).
- **Accessible UI**: labelled inputs, `role="alert"` errors, `aria-live` results, tables with captions and scoped headers, visible focus, funded-ratio bar with a text equivalent.
- **Integer-cents money** end to end; dollar formatting only at display.

## Tech stack

React.js · TypeScript · JavaScript · HTML5 · CSS3 · Node.js (zero-dependency REST API) · REST APIs · WCAG accessibility · Jest-style tests (Node's built-in test runner, 15 tests)

## Architecture

```mermaid
flowchart LR
    UI["Planner UI<br/>React + TypeScript · accessible form"] --> API["POST /api/analyze<br/>Node.js REST API"]
    API -->|valid| CORE["lib/college.js<br/>cost inflation · savings simulation · required-monthly solver"]
    API -->|invalid| ERR["400 + per-field errors"]
    CORE --> RES["Results<br/>gap · funded % · status · required/month"]
    CORE --> COMP["Coverage levels + sensitivity<br/>50/75/100% · return · inflation · delay"]
    API --> STORE["Saved scenarios<br/>in-memory via REST API"]
```

The same diagram is in [`docs/architecture.svg`](docs/architecture.svg). One pure core (`lib/college.js`) is shared by the API and the tests, so UI, API, and tests can never disagree about the math. `public/index.html` is a dependency-free demo page served by the API; `src/` mirrors it in React + TypeScript.

## How to run

No install needed (zero runtime dependencies; React/TypeScript are declared for the `src/` mirror).

```bash
npm start        # http://localhost:3030  (PORT env var overrides)
npm test         # 15 tests, Node's built-in runner
```

Try the API:

```bash
curl -s localhost:3030/api/defaults
curl -s -X POST localhost:3030/api/analyze -H 'Content-Type: application/json' -d '{}'
curl -s -X POST localhost:3030/api/analyze -H 'Content-Type: application/json' \
  -d '{"monthlyContributionCents": 50000, "targetCoveragePct": 100}'
curl -s -X POST localhost:3030/api/scenarios -H 'Content-Type: application/json' \
  -d '{"name": "Base plan", "plan": {}}'
```

Invalid input returns `400` with per-field errors, e.g. `{"childAge": 40}` → `{"error":"Validation failed","fields":{"childAge":"must be between 0 and 25"}}`.

## Honest limits

- Constant assumed inflation and return — real costs and markets vary year to year; sensitivity ranges are shown instead of pretending precision.
- Projected balance is compared with the total cost at college start; growth *during* college and pay-as-you-go cash flow are not modelled (conservative).
- No taxes, account-type rules (e.g. 529 plan specifics), financial-aid formulas, or loan modelling.
- Saved scenarios are in-memory only (no database, reset on restart).
- Sample data only; not financial advice.
