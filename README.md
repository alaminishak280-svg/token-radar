[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/alaminishak280-svg/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/alaminishak280-svg/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — 198 pre-token protocols, $11.77B implied launch value: Steakhouse $2.53B, Gauntlet $1.51B — ranked from the snapshot itself, every protocol with a farm plan

A token launch radar for the [make.fun bounty](https://make.fun/bounty/token-radar-01).
It reads the sealed DefiLlama snapshot (758 protocols, 14 Nov 2026), finds the
protocols that record no token and are not a wrapped, staked or bridged product
of a token that already trades, ranks them by what their launch would be worth,
and hands in a dashboard with the board, a detail view for every protocol, and
the steps to farm each one.

## The board

- **198 pre-token protocols ranked** — all 40 of the snapshot's watchlist, plus
  158 more below the $50M floor that pass the same launch-candidate test.
- **$11.77B total implied launch value.** #1 Steakhouse Financial $2.53B,
  #2 Sentora Curator $2.24B, #3 Gauntlet $1.51B.
- **342 protocols record no token** in the snapshot; 416 already trade one.
  The board separates the two: only the pre-token ones are ranked.

## How the value is built

`implied value = TVL × launch multiple × growth × age × chains`

- **Launch multiple:** median market-cap / TVL of launched protocols in the
  same category, computed from the snapshot itself (128 launched protocols
  carry a positive market cap), shrunk toward the global median 0.223
  (weight 5) and clamped to 0.05–1. A category with one launched protocol
  cannot set the board's scale on its own.
- **Growth:** 1 + half the 7-day TVL change (clamped to −20%…+30%).
- **Age:** 1 + 0.15 × ln(1 + years since listing with no token).
- **Chains:** 1 + 0.02 per extra chain, up to 10.

Nothing is a hardcoded list of names: the candidate set comes from the
watchlist's own exclusion tests, and every multiple comes from the snapshot.
A protocol is listed as "records no token" — that is DefiLlama's record,
never proof it has none. The implied value is this radar's own claim about
what a launch would be worth if the protocol's record stayed as it is; it
does not predict whether or when a token is issued.

## Farm plans

Every row carries a 5-step farm plan, generated from the protocol's own
category, main chain and TVL, with concrete costs and times (gas per
transaction, setup and weekly time, claim-window preparation). Risk
curators, lending, DEXs, RWA, derivatives and ten more playbooks; the
dashboard shows the plan in each protocol's detail view.

## Run it

Requires Node.js 22.18 or later, standard library only, no network.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path/to/snapshot.json>
```

`main.ts` writes `board.json`, `dashboard/data.js`, copies `dashboard/` and
`screenshots/` to the output directory, and writes `dossier.json` with
`buildDossier` from `vendor/makefun-board.ts`. The run is deterministic:
two runs write byte-identical output.

## Layout

- `main.ts` — entrypoint (Node 22)
- `lib/model.ts` — candidate test, launch multiples, implied-value model
- `lib/farm.ts` — farm-plan playbooks
- `vendor/makefun-board.ts` — dossier builder, byte-for-byte from the kit
- `dashboard/` — the static page (index.html, app.css, app.js; data.js is generated)
- `screenshots/` — the board, a protocol detail view, and a filtered view

License: MIT.
