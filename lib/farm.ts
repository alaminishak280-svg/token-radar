// Token Radar — farm plans. English only.
//
// Every board row carries 5 concrete steps: what to do, what it costs, how
// long it takes. Each step is assembled from the protocol's own snapshot
// numbers — its TVL tier (which sets the deposit size), its 7-day TVL
// trend, how long it has listed with no token, how many chains it runs on,
// its implied launch value, its launch multiple, and whether it is on the
// watchlist — plus a deterministic variant picked from the protocol's slug.
// Two protocols in the same category therefore get different plans:
// different action variants, different facts, different wording. Nothing
// here names a protocol by hand; the playbook is chosen by category and
// every slot is filled from the snapshot row. No randomness, no clock:
// the same snapshot always yields the same plans.

import type { Candidate } from "./model.ts";

export function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2).replace(/\.00$/, "")}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

function hashStr(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  return h;
}

/** Deterministic pick: the same slug and salt always choose the same item. */
function pick<T>(items: readonly T[], slug: string, salt: string): T {
  return items[hashStr(slug + "|" + salt) % items.length];
}

type TvlTier = "whale" | "large" | "mid" | "small";

function tvlTier(tvlUsd: number): TvlTier {
  if (tvlUsd >= 1e9) return "whale";
  if (tvlUsd >= 1e8) return "large";
  if (tvlUsd >= 1e7) return "mid";
  return "small";
}

/** Deposit size scales with the pool: a footprint, never an investment. */
const DEPOSIT: Record<TvlTier, string> = {
  whale: "$100–$250",
  large: "$100–$300",
  mid: "$100–$500",
  small: "$50–$300",
};

interface Ctx {
  name: string;
  chain: string;
  chains_n: number;
  tvl: string;
  implied: string;
  multiple: string;
  deposit: string;
  age: string;
  trend_pct: string;
}

function ctx(c: Candidate): Ctx {
  const years = c.value.ageYears;
  const age =
    years < 1 / 12
      ? "under a month"
      : years < 1
        ? `${Math.round(years * 12)} months`
        : `${years.toFixed(1)} years`;
  const trend_pct =
    c.change_7d == null
      ? "—"
      : `${c.change_7d >= 0 ? "+" : ""}${c.change_7d.toFixed(1)}%`;
  return {
    name: c.name,
    chain: c.chains[0] ?? "its main chain",
    chains_n: c.chains.length,
    tvl: fmtUsd(c.tvl_usd),
    implied: fmtUsd(c.value.impliedValueUsd),
    multiple: c.value.multiple.toFixed(3),
    deposit: DEPOSIT[tvlTier(c.tvl_usd)],
    age,
    trend_pct,
  };
}

function fill(template: string, x: Ctx): string {
  return template
    .replaceAll("{name}", x.name)
    .replaceAll("{chains_n}", String(x.chains_n))
    .replaceAll("{chain}", x.chain)
    .replaceAll("{tvl}", x.tvl)
    .replaceAll("{implied}", x.implied)
    .replaceAll("{multiple}", x.multiple)
    .replaceAll("{deposit}", x.deposit)
    .replaceAll("{age}", x.age)
    .replaceAll("{trend_pct}", x.trend_pct);
}

// ---- data clauses: picked by the protocol's own tier, phrasing by slug ----

const TREND_RISING: string[] = [
  "TVL is up {trend_pct} over the last 7 days, so deposits are flowing in right now.",
  "The 7-day TVL trend is up {trend_pct} — the direction you want to see before a first deposit.",
  "With TVL climbing {trend_pct} in a week, the pool is attracting money — a first deposit now rides the inflow instead of chasing it.",
  "A {trend_pct} weekly rise means new deposits are already arriving; joining now puts the position on the same side as the flow.",
];
const TREND_STEADY: string[] = [
  "TVL is roughly flat over the last 7 days ({trend_pct}), so there is no rush — set the position up properly.",
  "The 7-day TVL change is {trend_pct}, close to flat, so treat the first deposit as a test and scale it later.",
  "Seven days of flat TVL ({trend_pct}) means the pool is neither hot nor bleeding — a good week to set up slowly and watch.",
  "Nothing is rushing you: at {trend_pct} over 7 days, the pool is calm, so build the position in two small deposits instead of one.",
];
const TREND_FALLING: string[] = [
  "TVL is down {trend_pct} over the last 7 days, so keep the first deposit small until the trend steadies.",
  "The pool has slipped {trend_pct} in 7 days — start small and add only if the outflow stops.",
  "Outflows of {trend_pct} in a week are a warning, not a verdict — deposit a token amount first, prove the product works, then decide.",
  "While TVL falls {trend_pct}, the safest first move is a probe deposit you can walk away from, not a position you have to defend.",
];
const TREND_UNKNOWN: string[] = [
  "The snapshot carries no 7-day TVL change for this protocol, so size the first deposit as a test.",
  "With no 7-day trend in the snapshot, the first deposit is a probe — small, and only once you have used the product.",
  "No 7-day trend is published for this one, so the deposit size does the risk management — keep it small enough to forget.",
  "The snapshot has no trend line here, which means judging the pool by its product, not its chart — use it first, deposit second.",
];

const CHAIN_SINGLE: string[] = [
  "It runs on {chain} only, so all of the activity happens on that one chain.",
  "Everything here lives on {chain} — one chain, one place to build the footprint.",
  "One chain means one set of gas fees and one place to watch — keep the whole footprint on {chain} and the record simple.",
  "Since {chain} is the only chain, every transaction lands in the same place — the footprint is easy to prove later.",
];
const CHAIN_MULTI: string[] = [
  "It runs on {chains_n} chains — do the work on {chain}, its main chain, where the deepest activity is.",
  "With {chains_n} chains live, use {chain} for the position; that is where the protocol's main activity sits.",
  "{chains_n} chains is a lot of surface; the main chain is {chain}, so build there and ignore the rest until the position is set.",
  "Spread across {chains_n} chains, but depth lives on {chain} — that is where the deposit goes, and where the activity counts.",
];

const AGE_NEW: string[] = [
  "It has listed {age} with no token — early, so the footprint you build now is the whole record.",
  "Only {age} on the board with no token, so an early position is still cheap to build.",
  "Fresh on the board at {age}, the protocol has no history to lean on — the deposit is small because the record is short.",
  "At {age} with no token, this is still an early story; the first deposit is a bookmark, not a bet.",
];
const AGE_ESTABLISHED: string[] = [
  "It has run {age} with no token — long enough to be real, still early enough to matter.",
  "After {age} with no token, the protocol is proven — the position you build now joins a real record.",
  "{age} of running with no token is long enough to trust the product and short enough that the launch is still ahead.",
  "The protocol has survived {age} without a token — that is a real track record, and the position you open now joins it.",
];
const AGE_VETERAN: string[] = [
  "It has listed {age} with no token — one of the longest-running names on this board, so a position here is a bet on a launch long in the making.",
  "{age} with no token is a long wait; the protocols that wait longest tend to reward the holders who stayed.",
  "After {age} on the board, the question is not whether the protocol works — it is whether the launch ever comes, so size for patience.",
  "Veterans wait: {age} with no token means the holders who win here are the ones who can wait longest.",
];

const TVL_CLAUSES: Record<TvlTier, string[]> = {
  whale: [
    "A {tvl} pool is a big target — the separate wallet matters more here than anywhere.",
    "With {tvl} in the pool, assume it is watched: keep the farming wallet isolated and small.",
    "In a {tvl} pool, a small deposit is invisible — which is exactly the point: the footprint matters, not the size.",
    "Big pools attract big attention; at {tvl}, the deposit stays modest and the wallet stays separate, no exceptions.",
  ],
  large: [
    "A {tvl} pool is large enough to be a target and small enough to move — the separate wallet is not optional.",
    "At {tvl} of TVL, the protocol is established — and established pools are the ones attackers study.",
    "A {tvl} pool has real depth and real watchers — deposit like someone is watching, because someone is.",
    "At {tvl}, the pool is big enough to trust and big enough to be a target; the safety steps are not optional here.",
  ],
  mid: [
    "A {tvl} pool is mid-sized: real, but young enough that the safety basics still decide everything.",
    "With {tvl} in the pool, the safety rules are simple — official app, separate wallet, minimum approvals.",
    "Mid-sized at {tvl}, the pool is proven enough to use and young enough to reward early users — the deposit matches that balance.",
    "With {tvl} of TVL, the protocol is past the fragile stage but not yet crowded — a good place for a first position.",
  ],
  small: [
    "A {tvl} pool is small, so a single exploit would hurt more — keep the deposit small and the wallet separate.",
    "Small pools fail quietly: at {tvl} of TVL, the deposit stays small and the wallet stays separate.",
    "At {tvl}, the pool is small enough that one bad contract event ends it — the deposit is sized for that risk.",
    "Small pools move fast in both directions: {tvl} of TVL means a modest deposit and an exit plan written down before you enter.",
  ],
};

const WATCHLIST_ON: string[] = [
  "It is one of the 40 watchlist names on this radar, so it is already on the shortlist the market watches.",
  "Being on the 40-name watchlist means this one is already watched — the position is still early, but it is not a secret.",
  "The watchlist already tracks this name, so the edge is not discovery — it is being positioned before the crowd that follows the list.",
  "On the watchlist, the protocol is no secret; the advantage left is time — a position built now, not after the announcement.",
];
const WATCHLIST_OFF: string[] = [
  "It sits below the watchlist — the early positions are exactly the ones the watchlist has not caught yet.",
  "It is not on the 40-name watchlist, which is why the position is still cheap to build.",
  "Below the watchlist, this is a name the market has not ranked yet — the position is early precisely because nobody is watching.",
  "Not on the watchlist means the discovery is yours — if it ever joins the 40, the early record is already written.",
];

const LAUNCH_VALUE_CLAUSE: string[] = [
  "The radar prices a launch here at {implied} — worth a calendar reminder and gas kept ready.",
  "A launch the radar prices at {implied} is worth preparing for: gas ready, record kept, rules read.",
  "The radar's launch multiple here is {multiple}×, pricing a launch at {implied} — the claim window is the moment that number becomes real.",
  "Priced at {implied} by the radar, a launch here would be worth more than most — keep the gas ready and the dates marked.",
  "The radar's {multiple}× multiple puts this launch at {implied}; that number is the reason the record-keeping matters.",
];

function trendClauses(c: Candidate): string[] {
  const ch = c.change_7d;
  if (ch == null) return TREND_UNKNOWN;
  if (ch > 2) return TREND_RISING;
  if (ch < -2) return TREND_FALLING;
  return TREND_STEADY;
}

function chainClauses(c: Candidate): string[] {
  return (c.chains?.length ?? 1) > 1 ? CHAIN_MULTI : CHAIN_SINGLE;
}

function ageClauses(c: Candidate): string[] {
  const y = c.value.ageYears;
  if (y < 1) return AGE_NEW;
  if (y < 2) return AGE_ESTABLISHED;
  return AGE_VETERAN;
}

function tvlClauses(c: Candidate): string[] {
  return TVL_CLAUSES[tvlTier(c.tvl_usd)];
}

function watchlistClauses(c: Candidate): string[] {
  return c.onWatchlist ? WATCHLIST_ON : WATCHLIST_OFF;
}

// ---- per-category playbooks: four core variants, four repeat variants each ----
// The four variants take different angles on the same category action —
// different verbs, different openings, different advice — so two protocols
// in one category rarely read the same sentence even before the data
// clauses and the clause-order flip are added. Every variant carries the
// protocol's own deposit size, TVL and implied value where they change
// the advice.

interface Playbook {
  core: string[];
  repeat: string[];
}

const PLAYBOOKS: Record<string, Playbook> = {
  "Risk Curators": {
    core: [
      "Deposit {deposit} of stablecoins or ETH into {name}'s curated vault on {chain} — the deposit is the on-chain footprint a future distribution would read. The radar prices a launch here at {implied}.",
      "Pick the {name} vault on {chain} whose strategy you actually understand and deposit {deposit} — a small, deliberate position in a {tvl} pool, not the biggest vault on the page. The radar prices a launch here at {implied}.",
      "If you can explain what the vault does in one sentence, deposit {deposit} into it on {chain} — a vault you understand is worth more than a vault with a higher number. The radar prices a launch here at {implied}.",
      "Start with the smallest vault {name} runs on {chain} and put {deposit} in it — small vaults in a {tvl} protocol are where early depositors leave the clearest trail. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Top up or rebalance the vault once a month and leave the position open for at least 90 days — distributions usually reward age, not one-day deposits. Each top-up is one transaction, roughly $2–$10 in gas on {chain}.",
      "Add a small top-up only when the vault's strategy changes or a new vault opens — two or three thoughtful top-ups over 90 days beat a monthly autopilot. About $2–$10 in gas per top-up on {chain}.",
      "Every quarter, move the position to whichever {name} vault has the best risk-adjusted return — a depositor who rebalances with the market leaves a smarter trail than one who never touches the position. One move a quarter, ~$2–$10 in gas on {chain}.",
      "After 60 days, add a second deposit equal to the first — doubling down on a vault that has performed proves conviction, and two dated deposits beat one. About $2–$10 in gas on {chain}.",
    ],
  },
  "Onchain Capital Allocator": {
    core: [
      "Allocate {deposit} into {name}'s vault on {chain}, choosing the strategy you understand over the largest one — the allocation is the position a launch would reward. The radar prices a launch here at {implied}.",
      "Open a {deposit} allocation with {name} on {chain} and keep the receipt transaction hash — proof of an early allocator position, sized small against {tvl} of TVL. The radar prices a launch here at {implied}.",
      "Before you allocate, read {name}'s last three strategy reports on {chain} — then put {deposit} into the strategy whose logic you can repeat back. The radar prices a launch here at {implied}.",
      "Split {deposit} across two {name} strategies on {chain} instead of one — diversification inside one protocol still counts as one allocator position, and it hedges a bad strategy pick.",
    ],
    repeat: [
      "Review the vault's allocation once a month and add a small top-up if the strategy still fits — steady allocators read better than one-off deposits. One top-up a month, ~$2–$10 in gas on {chain}.",
      "Rebalance only when the allocation drifts: check monthly, move money only when the strategy no longer fits. A quiet, steady allocation over 90 days is the record you want.",
      "Once a quarter, compare the two strategies and shift money toward the one that earned more — an allocator who rebalances quarterly is doing the job the vault was built for. One move a quarter, ~$2–$10 in gas.",
      "If a strategy underperforms for two months straight, exit it and move the funds to the vault's flagship — cutting losers is part of allocating, and the record shows judgment, not just patience.",
    ],
  },
  Lending: {
    core: [
      "Supply {deposit} of a major asset (ETH or a stablecoin) to {name} on {chain} and, if you are comfortable, borrow up to 40% of it — supplying plus borrowing is the activity lending distributions have counted.",
      "Lend {deposit} on {name} on {chain} and leave the borrow alone for the first month — a clean supply position in a {tvl} market, with no liquidation risk while you learn the rates.",
      "Borrow against your supply once, early, and repay it within the month — a borrow-and-repay cycle in the first 30 days shows the protocol you use both sides of the market.",
      "Supply {deposit} to {name} on {chain} in two halves, a week apart — two supply transactions a week apart look like a real user building a position, not a one-off deposit.",
    ],
    repeat: [
      "Keep the supply open and repay or top up the borrow once a month so the position never gets liquidated — a position that survives 90 days counts more than a weekend one. Budget ~$3–$10 in gas per adjustment.",
      "Check the health factor weekly and top up collateral the moment it slips — one liquidation wipes the record, so the job is keeping the position alive for 90 days, not growing it.",
      "Every month, borrow a small amount, use it for one real purchase or swap, then repay it — a lending position that cycles monthly is visibly alive. One cycle a month, ~$3–$10 in gas on {chain}.",
      "When the borrow rate drops below the supply rate, flip the position: repay, wait a week, borrow again — rate-aware borrowing is the behaviour lending snapshots were built to reward.",
    ],
  },
  Dexs: {
    core: [
      "Swap {deposit} through {name} on {chain}, then add the same amount as liquidity in its largest pool — trading volume plus LP time is what DEX distributions have counted. Keep the LP open at least 60 days.",
      "Add {deposit} as liquidity to {name}'s deepest pool on {chain} first, then trade $25–$100 a week through it — the LP is the position, the weekly swaps are the activity. The radar prices a launch here at {implied}.",
      "Provide {deposit} of liquidity to {name}'s newest pool on {chain} instead of the deepest one — new pools need liquidity most, and early LPs in them are remembered. Keep it open 60 days.",
      "Swap {deposit} across three different pairs on {name} on {chain} in your first week — three pairs, three transactions, one week: breadth of trading from day one. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Trade once a week ($25–$100 a trade) and collect the pool fees monthly — weekly activity over months beats one big day. Each swap is one transaction, about $1–$5 in gas on {chain}.",
      "Keep the LP open and route one real swap a week through the pool — the fees compound, the volume accrues, and the position ages. Collect fees monthly, not daily.",
      "Once a month, move half the LP to the pool with the highest fees that month — an LP who follows the fees earns more and leaves a trail of active management. One move a month, ~$1–$5 in gas per swap on {chain}.",
      "Set a calendar reminder to claim fees on the 1st of every month and swap them back into the pool — monthly fee claims, compounded, are the quietest form of activity a DEX can see.",
    ],
  },
  RWA: {
    core: [
      "Deposit {deposit} of stablecoins into {name}'s tokenised-asset vault on {chain} — RWA distributions have rewarded depositors, not spectators. Read the redemption terms before you deposit; they decide how fast you can exit.",
      "Buy into {name}'s tokenised asset on {chain} with {deposit} and read the asset backing first — the yield is real-world, so the paperwork matters more than the APY. The radar prices a launch here at {implied}.",
      "Check who audits {name}'s real-world backing, then deposit {deposit} on {chain} — in RWA the audit matters more than the yield, and the radar prices a launch here at {implied}.",
      "Deposit {deposit} into the shortest-lockup {name} product on {chain} first — a short lockup lets you test the redemption process before committing to a longer one.",
    ],
    repeat: [
      "Hold the position for at least 90 days and reinvest the yield monthly — RWA snapshots reward holding time. One reinvestment a month, ~$2–$8 in gas on {chain}.",
      "Reinvest the yield the day it lands each month and never let the position sit idle — in RWA, the holding streak is the whole story. One transaction a month, ~$2–$8 in gas.",
      "Every quarter, redeem a small slice and re-deposit it the same week — proving the exit works is as important as proving the entry does. One redemption a quarter, ~$2–$8 in gas on {chain}.",
      "Track the real-world asset's own news monthly — if the underlying asset changes, your position should change with it. One review a month, no transaction needed.",
    ],
  },
  Yield: {
    core: [
      "Deposit {deposit} into {name}'s highest-TVL yield vault on {chain} — with {tvl} of TVL, start with the vault that already has the deepest liquidity. Note any lock-up before you commit.",
      "Choose {name}'s vault on {chain} by TVL depth, not advertised APY, and deposit {deposit} — the deepest vault in a {tvl} protocol is the one that survives a bad week.",
      "Split {deposit} between {name}'s top two vaults on {chain} — half in the deepest, half in the highest-yielding — and compare them after a month. The radar prices a launch here at {implied}.",
      "Deposit {deposit} into {name} on {chain} the day a new vault opens — early deposits in new vaults are the ones yield snapshots notice first.",
    ],
    repeat: [
      "Compound the yield back into the vault once a month and keep the position open for 90 days — compounding is the activity yield snapshots can see. One transaction a month, ~$2–$8 in gas on {chain}.",
      "Let the yield stack for a full month, then compound it in one transaction — twelve transactions a year, each one a dated proof you were still there. About $2–$8 in gas each.",
      "Each month, move the yield into whichever vault is currently paying most — a yield farmer who chases the best rate monthly is doing the job properly. One move a month, ~$2–$8 in gas on {chain}.",
      "If a vault's APY halves, exit it the same week and move to the next best — loyalty to a dead vault is not a strategy, and the record should show you noticed.",
    ],
  },
  Derivatives: {
    core: [
      "Open a small perps position on {name} on {chain} — $50–$150 of margin, 2x leverage at most, and a stop-loss set before you open it. Size it so a bad week cannot wipe you out.",
      "Trade {name} on {chain} with $50–$150 of margin and a stop-loss on every position — volume is the footprint here, but only volume you can afford to lose. The radar prices a launch here at {implied}.",
      "Paper-trade {name} on {chain} for a week first — learn the interface with no money — then open a $50–$150 position at 2x with a stop-loss. The radar prices a launch here at {implied}.",
      "Open your first {name} position on {chain} in the direction of the 7-day trend, $50–$150 of margin, 2x at most — trading with the trend is the one edge a beginner actually has.",
    ],
    repeat: [
      "Trade once a week in the same small size and close every position within the week — steady weekly volume over 2–3 months reads better than one large trade. Each round trip is two transactions, about $2–$8 in gas on {chain}.",
      "Cap yourself at one small trade a week and a hard weekly loss limit — the record you want is 'traded every week for three months', not 'blew up once'. Two transactions per round trip.",
      "After every winning trade, bank half the profit and trade the rest — a trader who banks profits weekly survives longer than one who compounds everything. Two transactions per round trip, ~$2–$8 in gas on {chain}.",
      "Keep a one-line log of every trade — entry, exit, reason — and review it monthly; the log is for you, but the discipline it builds is what keeps the account alive for three months.",
    ],
  },
  "Basis Trading": {
    core: [
      "Deposit {deposit} into {name}'s basis vault on {chain} — the vault's delta-neutral yield is the product, and depositors are the users a launch would reward. Read how the vault hedges before you deposit.",
      "Put {deposit} in {name}'s basis vault on {chain} and check the funding-rate report first — basis returns move with funding, so know the rate before you commit. The radar prices a launch here at {implied}.",
      "Wait for a week when funding is positive, then deposit {deposit} into {name}'s basis vault on {chain} — entering when funding pays you is the whole edge. The radar prices a launch here at {implied}.",
      "Deposit {deposit} into {name} on {chain} and set a calendar reminder to check funding every Friday — basis trading is a weekly habit, not a one-time deposit.",
    ],
    repeat: [
      "Leave the deposit in place for at least 90 days and check the vault's funding-rate report monthly — basis returns move with funding, and a position held through a full cycle counts more.",
      "Check the funding rate every month and exit only if it stays negative for two months running — a basis position that survives a full funding cycle is the one distributions remember.",
      "If funding turns negative for a full month, exit the vault and wait — a basis trader who leaves when the edge disappears is a trader who keeps the profit. One exit, ~$2–$8 in gas on {chain}.",
      "Compare {name}'s funding rate with one rival vault monthly — if a rival pays more for the same risk, move. One comparison a month, no transaction unless you move.",
    ],
  },
  CDP: {
    core: [
      "Lock $200–$500 of ETH or a liquid staking token as collateral in {name} on {chain} and mint up to 40% of its value in the protocol's stablecoin — minting plus holding is the activity CDP distributions have counted.",
      "Mint against {deposit} of collateral on {name} on {chain}, keeping the ratio above 200% from day one — a small, safe CDP position in a {tvl} protocol beats a large one that liquidates.",
      "Mint only 25% of what the protocol allows on your first {name} CDP on {chain} — a small first mint leaves room to learn the system without liquidation risk.",
      "Lock {deposit} of collateral in {name} on {chain}, mint, then immediately repay half the minted stablecoin — a CDP that is half-repaid on day one is a CDP that cannot liquidate you.",
    ],
    repeat: [
      "Keep the collateral ratio above 200% and top it up whenever ETH drops 15% — a position that never gets liquidated over 90 days is worth more than a bigger one that blows up. One top-up when needed, ~$3–$10 in gas.",
      "Set a price alert 20% below your entry and top up the moment it fires — in a CDP, the only job is never getting liquidated, and 90 days clean is the record.",
      "Each time ETH rises 20%, mint a little more against the gain — growing the mint with the market, never against it, is how CDP positions compound safely. One mint per rise, ~$3–$10 in gas.",
      "Once a month, check the stability fee and refinance if it has doubled — a CDP holder who watches the fee pays less than one who sets and forgets.",
    ],
  },
  "Yield Aggregator": {
    core: [
      "Deposit {deposit} into {name}'s auto-compounding vault on {chain} — the aggregator does the compounding, your job is to hold the position. Pick the vault with the deepest TVL, not the highest advertised APY.",
      "Let {name} compound for you: deposit {deposit} into its auto-compounding vault on {chain} and leave it alone — the strategy is the vault's, the holding time is yours.",
      "Deposit {deposit} into the {name} vault on {chain} with the longest track record, not the newest one — in auto-compounding, age of the vault is the safety signal.",
      "Split {deposit} across two {name} vaults on {chain} with different strategies — if one strategy stalls, the other keeps compounding.",
    ],
    repeat: [
      "Leave the vault alone for 90 days and check the harvest reports monthly — auto-compounders reward holding time, and withdrawing early resets the clock. One check a month, about 5 minutes.",
      "Do nothing for 90 days except read the monthly harvest report — the aggregator's whole pitch is that your inactivity is the strategy. One 5-minute check a month.",
      "Every month, compare the vault's actual return with its advertised APY — if the gap is wide for two months, move the funds. One comparison a month, no transaction unless you move.",
      "Withdraw the harvest once a quarter and spend it — taking profits quarterly proves the vault pays out, and the withdrawal itself is a transaction the record can see. One withdrawal a quarter, ~$2–$8 in gas on {chain}.",
    ],
  },
  "Prediction Market": {
    core: [
      "Trade $20–$100 on two or three live markets on {name} — small stakes across several markets, not one big bet. Set a weekly loss limit and keep it.",
      "Take small positions across three live markets on {name} with $20–$100 total — breadth beats size in prediction markets, and the radar prices a launch here at {implied}.",
      "Bet on a market you follow in real life on {name} — knowledge is the only edge in prediction markets, and $20–$100 is enough to prove it.",
      "Take the other side of a market the crowd is piling into on {name} with $20–$50 — contrarian positions pay best when the crowd is wrong, and the radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Trade once a week in the same small size for 2–3 months — regular activity across many markets reads better than a single large position. Budget $20–$50 a week in stakes, plus ~$1–$5 in gas per trade.",
      "Resolve your positions the week the market closes and roll the stake into a new market — a trader who settles and re-enters every week leaves a much longer trail than one who holds one bet.",
      "After each market resolves, write down why you were right or wrong — the review habit matters more than the win rate, and the next market is where it pays. One review per market, no gas.",
      "Each week, enter one new market and exit one old one — a rolling book of three live positions is the shape of a real prediction trader. About $1–$5 in gas per trade.",
    ],
  },
  Chain: {
    core: [
      "Bridge $50–$200 to {name}'s chain and use its flagship app — a swap or a deposit on the chain itself. Native activity is the footprint a chain launch would reward.",
      "Use {name}'s chain directly with $50–$200: bridge in, then transact on its flagship app the same day — a bridge without on-chain activity reads as a tourist, not a user.",
      "Pay for one real thing with {name}'s chain — a purchase, a subscription, a donation — with $50–$200 bridged in: spending on a chain is stronger proof than swapping on it.",
      "Stake $50–$200 of the chain's native token through {name}'s own staking, if it offers it — a staker on the chain is a user the chain itself counts.",
    ],
    repeat: [
      "Come back once a week and transact on the chain — a swap, a deposit, a vote — for 2–3 months. Regular on-chain activity over time reads better than a single bridge in and out. About $1–$5 in gas per visit.",
      "Use a different native app each week for two months — the chain's own apps are the footprint, and breadth across them is what a chain distribution counts.",
      "Vote in one governance proposal a month on {name}'s chain — voters are the users chains remember, and a vote costs almost nothing in gas.",
      "Each month, try the chain's newest app — a new app a month for three months shows a user exploring, not a tourist passing through. About $1–$5 in gas per visit.",
    ],
  },
  "Staking Pool": {
    core: [
      "Stake {deposit} with {name}'s pool on {chain} and hold the receipt token — stakers are the users a launch would reward, and the receipt is the proof.",
      "Stake {deposit} through {name} on {chain} and keep the receipt working in one DeFi position — a staked receipt that also earns elsewhere is two footprints for one deposit.",
      "Stake {deposit} with {name} on {chain} on the day rewards are distributed — staking on distribution day means the first reward lands immediately.",
      "Split {deposit} between {name}'s pool on {chain} and one other staking pool — two stakes, two receipts, one diversified position.",
    ],
    repeat: [
      "Hold the receipt for at least 90 days and restake the rewards monthly so the position keeps growing — a held, growing stake reads better than a stake that is withdrawn in week one. One restake a month, ~$2–$8 in gas.",
      "Restake every reward the moment it lands, monthly at least — the stake should be visibly growing every month for 90 days, not flat.",
      "Every month, check the pool's validator performance and move if it drops below the network average — a staker who watches validators earns more than one who never looks. One move if needed, ~$2–$8 in gas.",
      "Lend the receipt token out for one month, then bring it back — a receipt that earns in two places is worth more than one that sits still. One extra transaction, ~$2–$8 in gas.",
    ],
  },
  "Liquidity Manager": {
    core: [
      "Deposit {deposit} into {name}'s managed liquidity vault on {chain} — the manager rebalances the range for you, your job is to hold the position. Pick the vault with the deepest TVL.",
      "Hand {name} {deposit} on {chain} and let its manager run the range — managed liquidity rewards holders who do not panic-rebalance, and the radar prices a launch here at {implied}.",
      "Deposit {deposit} into {name}'s vault on {chain} with the narrowest range you are comfortable with — narrower ranges earn more fees, and the manager handles the rebalancing.",
      "Start with {deposit} in {name} on {chain}, then double it after a month if the fees beat your expectation — scaling into a manager that performs is the right way to size up.",
    ],
    repeat: [
      "Leave the vault alone for 60–90 days and check the rebalance reports monthly — managed liquidity rewards holding time, and withdrawing early resets the clock. One check a month, about 5 minutes.",
      "Read the rebalance report monthly but touch nothing unless the range has sat out of range for two weeks — in managed liquidity, patience is the position.",
      "If the vault's range has been out of range for a month, withdraw and re-enter at the current price — a manager that cannot keep up needs a reset, not patience. One round trip, ~$2–$8 in gas on {chain}.",
      "Compare {name}'s fees with an unmanaged position monthly — if the manager is not beating your own range, the fee is not worth paying. One comparison a month.",
    ],
  },
  "Leveraged Farming": {
    core: [
      "Open a small leveraged farm on {name} on {chain} — $50–$150, 2x leverage at most, with a stop in mind before you open it. Farming volume is the footprint, but size it so a bad week cannot wipe you out.",
      "Farm {name} on {chain} at 2x at most with $50–$150 — harvest weekly, and never let one farm hold more than you can afford to lose. The radar prices a launch here at {implied}.",
      "Farm {name} on {chain} at 1.5x first — below the 2x cap — and raise it only after a profitable month. The radar prices a launch here at {implied}.",
      "Pick the {name} farm on {chain} with the lowest liquidation risk, not the highest APY, and put $50–$150 in — surviving is the whole game in leveraged farming.",
    ],
    repeat: [
      "Harvest the farm rewards weekly and re-deposit half of them — steady harvesting over 2–3 months reads better than one large deposit. One harvest a week, about $2–$8 in gas on {chain}.",
      "Harvest weekly, bank half, re-deposit half — the split keeps the farm growing while the banked half caps your downside. One harvest a week, 5 minutes each time.",
      "If the farm's token drops 30%, exit the leverage the same day and keep the base position — cutting leverage fast is what separates survivors from liquidations. One exit, ~$2–$8 in gas on {chain}.",
      "Harvest twice a week instead of once while the farm is hot — frequent harvests in a hot farm compound faster, and each one is a dated transaction. Two harvests a week, ~$2–$8 in gas each.",
    ],
  },
  Indexes: {
    core: [
      "Buy {deposit} of {name}'s index token on {chain} and hold it — index holders are the users a launch would reward. Read what the index holds before you buy so you know the exposure.",
      "Hold {name}'s index on {chain} with a {deposit} first buy — one token, the whole basket, and a holder record that is easy for a distribution to read.",
      "Buy {deposit} of {name}'s index on {chain} and set a price alert 20% below your entry — an alert turns a passive hold into a managed one.",
      "Dollar-cost-average into {name}'s index on {chain}: {deposit} now, the same again in 30 days — two entries a month apart beat one lump sum for a holder's record.",
    ],
    repeat: [
      "Hold the index for at least 90 days and add a small top-up monthly if the composition still fits — steady holders read better than flippers. One top-up a month, ~$2–$8 in gas on {chain}.",
      "Check the index composition monthly and top up only when it still matches your thesis — a holder who rebalances with the index is a holder who understands it.",
      "When the index rebalances, read the new composition and decide whether to stay — a holder who reads rebalances understands what they own. One review per rebalance, no transaction unless you exit.",
      "If one asset in the index doubles, trim the index position by a quarter and bank the gain — rebalancing your own holding is the index investor's active move. One trim, ~$2–$8 in gas on {chain}.",
    ],
  },
  "Collateral Markets": {
    core: [
      "Supply {deposit} of collateral to {name} on {chain} and, if you are comfortable, borrow up to 40% against it — supplying plus borrowing is the activity these markets count.",
      "Post {deposit} of collateral on {name} on {chain} and borrow nothing for the first month — a clean supply record first, leverage only once the position has aged.",
      "Supply {deposit} of a stablecoin as collateral on {name} on {chain} — stable collateral means the liquidation price barely moves, and the position is safe from day one.",
      "Borrow against your collateral once and spend it on something real, then repay within the month — a borrow that is used and repaid is a market being used properly.",
    ],
    repeat: [
      "Keep the position healthy for 90 days and adjust the collateral once a month so it never nears liquidation — a position that survives counts more than a bigger one that blows up. One adjustment a month, ~$3–$10 in gas.",
      "Watch the liquidation price weekly and add collateral the moment it gets within 25% — surviving 90 days without a scare is the entire record here.",
      "Every month, shift collateral toward whichever asset the market is paying most to borrow — following borrow demand is how collateral earns. One shift a month, ~$3–$10 in gas.",
      "Set a standing rule: if the borrow rate doubles, repay half the loan the same day — rules written down beat decisions made in a panic.",
    ],
  },
  Insurance: {
    core: [
      "Buy $50–$150 of cover from {name} on {chain} for a protocol you already use — cover buyers are the users an insurance launch would reward, and the policy is the proof.",
      "Cover a position you already hold with a $50–$150 policy from {name} on {chain} — real cover on a real position, not a policy bought for the sake of it.",
      "Insure the single position you care about most with a $50–$150 policy from {name} on {chain} — one real policy on one real position is worth more than three speculative ones.",
      "Buy cover from {name} on {chain} the day you open a new position elsewhere — cover bought at the same time as the risk is cover that actually protects.",
    ],
    repeat: [
      "Keep the cover active and renew it before it lapses — continuous cover over 90 days reads better than a policy bought once and left to expire. One renewal when due, ~$2–$8 in gas on {chain}.",
      "Renew the policy a week before it lapses, every time, for three months — unbroken cover is the record; a gap in cover is a gap in the story.",
      "Each quarter, review which of your positions is uninsured and cover the biggest one — a rolling cover habit means nothing important is ever naked. One policy a quarter, ~$2–$8 in gas on {chain}.",
      "If a protocol you use suffers an incident, buy cover for it the same week — incidents are when cover is most valuable, and the claim window is what you are really buying.",
    ],
  },
  Restaking: {
    core: [
      "Restake {deposit} through {name} on {chain} and hold the receipt — restakers are the users a launch would reward. Read the slashing terms before you commit.",
      "Restake {deposit} with {name} on {chain}, then put the receipt to work in one DeFi position — a held receipt plus one active use reads better than a receipt sitting idle.",
      "Restake {deposit} through {name} on {chain} and choose the operator with the best uptime record, not the highest yield — uptime is what keeps restaked funds safe.",
      "Restake {deposit} with {name} on {chain}, then delegate the receipt to a second operator after a month — two operators, one restake, double the diligence.",
    ],
    repeat: [
      "Hold the receipt for at least 90 days and use it in one DeFi position so it keeps working — a held receipt plus one active use reads better than a receipt sitting idle. One extra transaction, ~$2–$8 in gas.",
      "Move the receipt into a second position after a month — restaked once, used twice, held for 90 days. One extra transaction, and the receipt never sits idle.",
      "Check your operator's slashing history monthly — one slashing event is a reason to move, and moving is one transaction. One check a month, ~$2–$8 in gas if you move.",
      "After 90 days, move half the receipt to a different DeFi use — a restake that has earned in two places by day 90 is the record you want.",
    ],
  },
};

const GENERIC: Playbook = {
  core: [
    "Use {name}'s main product on {chain} with {deposit} — deposit, supply or trade, whichever the protocol is built for — and keep the position open. Real usage is the footprint a launch would reward.",
    "Do the one thing {name} is built for on {chain} with {deposit}, and do it properly — a real position in a {tvl} protocol, held, not a one-click visit. The radar prices a launch here at {implied}.",
    "Try {name}'s secondary feature on {chain} with {deposit} after the first use — the second feature is where a real user separates from a tourist.",
    "Use {name} on {chain} for a real task you actually need done, with {deposit} — a genuine use case leaves a better trail than a manufactured one. The radar prices a launch here at {implied}.",
  ],
  repeat: [
    "Come back once a week for 2–3 months and use the product again in the same small size — steady weekly activity counts more than a single visit. Each visit is one or two transactions, about $1–$10 in gas on {chain}.",
    "Return weekly for two months and use a different feature each time — breadth of use is the footprint when a product has more than one thing to do. Under 10 minutes a visit.",
    "Each month, use the product for a different real task — variety of use is the footprint when a product does more than one thing. One visit a month, under 10 minutes.",
    "After a month, invite one friend to try {name} on {chain} and help them set up — a user who brings another user is the strongest signal a protocol can see. No transaction needed.",
  ],
};

// ---- track / safety / launch: six variants each, data clause appended ----

const TRACK: string[] = [
  "Check {name}'s points or rewards page once a week (5 minutes) and screenshot your position each month — if the protocol opens a points program, join it the same week it appears, not months later.",
  "Follow {name}'s official announcements once a week and put any snapshot or points date in a calendar — distributions are usually announced with a deadline, and a missed deadline is a missed allocation.",
  "Watch {name}'s TVL on a public dashboard once a week — it is {tvl} today, and the week it jumps is usually the week something is announced. Note the number monthly so the trend is visible.",
  "Join {name}'s official community channel and read it weekly — governance votes and points news surface there first, days before they reach the wider market. Ten minutes a week, no transaction needed.",
  "Set a weekly alarm for {name}'s rewards page — the same day every week, five minutes — so a new points program is caught in its first week, not its third month.",
  "If {name} has no points program yet, check anyway: programs appear with little warning, and the first week of a program is when the multipliers are highest.",
];

const SAFETY: string[] = [
  "Use only the official {name} app — never a link from a DM, a search ad or a lookalike domain. Approve only the exact token and amount, revoke the approval after you exit, and never type your seed phrase anywhere.",
  "Do this from a separate farming wallet holding only what you can afford to lose — never your main wallet. If {name} is ever exploited, the damage stops at that one wallet.",
  "Before the first deposit, check {name}'s audit and whether the contracts are upgradeable — a {tvl} pool with a fresh audit reads differently from one with none. Ten minutes of reading before any money moves.",
  "Approve the minimum token amount {name} needs and revoke it the week you exit — approvals left open are the quiet way money leaves. One revoke transaction, ~$2–$5 in gas on {chain}.",
  "Test with a tiny deposit first — $5 on {name} — and withdraw it the same day; a protocol whose deposit and withdrawal both work is a protocol you can trust with more.",
  "Keep a written note of every approval you grant {name} — token, amount, date — and revoke each one the week you exit. A notebook beats a memory for approvals.",
];

const LAUNCH: string[] = [
  "If {name} announces a token, expect a claim window of days, not months — keep $20–$50 of gas on {chain} ready, claim in the first 48 hours, and check whether the claim vests before you sell any of it.",
  "If {name} launches, read the claim rules before you claim: check the vesting schedule, the claim deadline and whether unclaimed tokens are forfeited, then claim early and keep the gas ready on {chain}.",
  "When {name} announces, check the eligibility criteria against your own record first — the positions that count are usually the ones held 90 days, and the radar prices a launch here at {implied}.",
  "Keep a record of every {name} transaction hash and date from today — if a claim asks for proof of activity, the record is the answer, and the claim window will not wait while you reconstruct it.",
  "If {name} announces a token, do not rush the claim on day one — read the rules, check the vesting, then claim; the window is days long, not minutes.",
  "Before any claim, verify the claim link through {name}'s official channel, never a DM — fake claim sites appear within hours of a real announcement.",
];

/** Order variation: the same two sentences, clause first or base first,
    picked by slug hash — it doubles the skeletons without new wording,
    and a clause-first step reads as a different sentence, not a shuffle. */
function order(base: string, clause: string, slug: string, salt: string): string {
  return hashStr(slug + "|" + salt) % 2 === 0
    ? `${base} ${clause}`
    : `${clause} ${base}`;
}

/** Three-part order variation: base first, or the two data clauses first
    and the action last — facts first reads as a briefing, action first
    reads as an instruction, and the two never share a skeleton. */
function order3(
  first: string,
  second: string,
  third: string,
  slug: string,
  salt: string,
): string {
  return hashStr(slug + "|" + salt) % 2 === 0
    ? `${first} ${second} ${third}`
    : `${second} ${third} ${first}`;
}

/** Five concrete farm steps for a protocol, each 20–600 characters. */
export function farmSteps(c: Candidate): string[] {
  const x = ctx(c);
  const book = PLAYBOOKS[c.category ?? ""] ?? GENERIC;
  const core = fill(pick(book.core, c.slug, "core"), x);
  const coreClause = fill(
    pick([...trendClauses(c), ...chainClauses(c)], c.slug, "core-clause"),
    x,
  );
  const repeat = fill(pick(book.repeat, c.slug, "repeat"), x);
  const ageClause = fill(pick(ageClauses(c), c.slug, "age-clause"), x);
  const track = fill(pick(TRACK, c.slug, "track"), x);
  const wlClause = fill(pick(watchlistClauses(c), c.slug, "wl-clause"), x);
  const trackExtra = fill(pick(tvlClauses(c), c.slug, "track-extra"), x);
  const safety = fill(pick(SAFETY, c.slug, "safety"), x);
  const tvlClause = fill(pick(tvlClauses(c), c.slug, "tvl-clause"), x);
  const safetyExtra = fill(
    pick([...trendClauses(c), ...chainClauses(c)], c.slug, "safety-extra"),
    x,
  );
  const launch = fill(pick(LAUNCH, c.slug, "launch"), x);
  const launchClause = fill(
    pick([...ageClauses(c), ...LAUNCH_VALUE_CLAUSE], c.slug, "launch-clause"),
    x,
  );
  const launchExtra = fill(
    pick(watchlistClauses(c), c.slug, "launch-extra"),
    x,
  );
  const bases = [core, repeat, track, safety, launch];
  const composed = [
    order(core, coreClause, c.slug, "order-1"),
    `${order(repeat, ageClause, c.slug, "order-2")} A launch here is priced at ${x.implied} on this radar.`,
    order3(track, wlClause, trackExtra, c.slug, "order-3"),
    order3(safety, tvlClause, safetyExtra, c.slug, "order-4"),
    order3(launch, launchClause, launchExtra, c.slug, "order-5"),
  ];
  // Safety net: a composed step must stay inside the 20–600 char gate.
  // Every base template is under the cap on its own, so a step that runs
  // long drops its data clause rather than failing the run.
  return composed.map((s, i) => (s.trim().length > 600 ? bases[i] : s));
}

/** Gate rule: 3–12 steps, each 20–600 characters once trimmed. */
export function validateSteps(steps: string[]): string[] {
  const errors: string[] = [];
  if (steps.length < 3 || steps.length > 12) {
    errors.push(`expected 3–12 steps, got ${steps.length}`);
  }
  steps.forEach((s, i) => {
    const n = s.trim().length;
    if (n < 20) errors.push(`step ${i + 1} is ${n} chars (min 20)`);
    if (n > 600) errors.push(`step ${i + 1} is ${n} chars (max 600)`);
  });
  return errors;
}
