[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/alaminishak280-svg/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/alaminishak280-svg/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar v2: Huber size-curve value × peer odds (AUC 0.68), held-out twice, bootstrap rank ranges, integrity strip, costed farm verdicts

A token launch radar for the [make.fun bounty](https://make.fun/bounty/token-radar-01).
It reads the sealed DefiLlama snapshot (758 protocols, 14 Nov 2026), finds the
protocols that record no token and are not a wrapped, staked or bridged product
of a token that already trades, ranks them by what their launch would be worth,
and hands in a dashboard with the board, a detail view for every protocol, and
the steps to farm each one — every value fitted on the snapshot itself and
tested held-out twice, never asserted.

## The board

- **198 pre-token protocols ranked** — all 40 of the snapshot's watchlist, plus
  138 more below the $50M floor and 20 off-list above it, all passing the same
  launch-candidate test.
- **$1.11B total implied launch value.** #1 USDD $33.6M (bootstrap rank #1–4,
  $28.1M–$37.9M), #2 Veda $32.2M, #3 Steakhouse Financial $30.6M.
- **342 protocols record no token** in the snapshot; 416 already trade one.
  The board separates the two: only the pre-token ones are ranked. The other
  144 no-token protocols are set aside by the watchlist's own rule (128
  excluded category, 11 versioned name, 5 wrapped/staked word) — the ledger
  on the page accounts for all 758.

## How the value is built

`implied value = fitted if-it-launches value × token odds`

- **If-it-launches value:** `10^(2.805 + 0.552 × log10(TVL))` — a Huber
  log-log size curve fitted on the 128 already-traded protocols that carry a
  market cap. A slope below 1 is the finding: value grows more slowly than
  TVL, so the old flat-multiple board overstated the total ~10×.
- **Token odds:** logistic regression on age and the peer token rate (the
  share of other protocols in the same category that record a token), fitted
  on all 758 protocols. Base rate 0.549; Brier 0.224 in-sample, 0.225
  leave-one-out, 0.244 walk-forward; AUC 0.675 in-sample, 0.624 walk-forward.
- **Kept only if both held-out tests improve.** Every candidate term — size,
  growth, age, chains, peer multiple, peer rate, and a placebo (other
  protocols' growth, which must not help) — was tried in order, and a term
  survives only when it lowers the held-out miss in BOTH the leave-one-out
  and the walk-forward test. Value keeps size alone; odds keep age and peer
  rate. Growth, chains, the peer multiple and both placebos are rejected, and
  the tables on the page show every trial with its numbers.
- **Held-out miss, value model:** median ×1.86 leave-one-out, ×1.88
  walk-forward. P25–P75 band ×0.36–×3.85; 45% of walk-forward values land
  inside it (nominal 50%).
- **Uncertainty on every row:** bootstrap rank range (5th–95th percentile)
  and P25–P75 implied-value band from 100 seeded resamples of the fit
  samples.
- **Integrity strip:** the page refits the size curve in the browser, recomputes
  the odds Brier/AUC, the board total, the order, the watchlist and the
  ledger from the rows themselves, and recomputes the sha256 checksum of the
  canonical board (634e7f65) — and prints whether each check matches.

Nothing is a hardcoded list of names: the candidate set comes from the
watchlist's own exclusion tests, and every coefficient comes from the snapshot.
A protocol is listed as "records no token" — that is DefiLlama's record,
never proof it has none. The implied value is this radar's own claim about
what a launch would be worth if the protocol's record stayed as it is; it
does not predict whether or when a token is issued. The token odds are a peer
propensity, not a launch forecast.

## Farm plans and verdicts

Every row carries a 5-step farm plan, generated from the protocol's own
category, main chain and TVL. Every row also carries a costed verdict: gas
($6.00/tx on Ethereum, $0.10 on Solana, $1.50 elsewhere; 5 transactions),
time (45m setup + 10m per transaction + 45m monitoring + 15m per extra
chain), and an expected share (implied value × 5% community allocation /
20,000 farmers — a stated assumption; the ranking never depends on it).
Net = expected share − gas; Farm at net ≥ $25, Marginal at net ≥ −$25,
else Skip. 14 Farm, 167 Marginal, 17 Skip. Deposits are capital at risk,
never subtracted.

## Run it

Requires Node.js 22.18 or later, standard library only, no network.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path/to/snapshot.json>
```

`main.ts` writes `board.json`, `dashboard/data.js`, copies `dashboard/` and
`screenshots/` to the output directory, and writes `dossier.json` with
`buildDossier` from `vendor/makefun-board.ts`. The run is deterministic:
two runs write byte-identical output (about 35 seconds a run: the greedy
held-out selection and the 100-rep bootstrap dominate).

## Layout

- `main.ts` — entrypoint (Node 22)
- `lib/model.ts` — candidate test, Huber size curve, logistic odds, both-tests
  term selection, bootstrap bands, ledger accounting
- `lib/costs.ts` — costed farm verdicts (gas, time, expected share, net/hour)
- `lib/farm.ts` — farm-plan playbooks
- `vendor/makefun-board.ts` — dossier builder, byte-for-byte from the kit
- `dashboard/` — the static page (index.html, app.css, app.js; data.js is generated)
- `screenshots/` — the evidence-first cover (1024×1024), a protocol detail view,
  and a filtered view

License: MIT.
