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
];
const TREND_STEADY: string[] = [
  "TVL is roughly flat over the last 7 days ({trend_pct}), so there is no rush — set the position up properly.",
  "The 7-day TVL change is {trend_pct}, close to flat, so treat the first deposit as a test and scale it later.",
];
const TREND_FALLING: string[] = [
  "TVL is down {trend_pct} over the last 7 days, so keep the first deposit small until the trend steadies.",
  "The pool has slipped {trend_pct} in 7 days — start small and add only if the outflow stops.",
];
const TREND_UNKNOWN: string[] = [
  "The snapshot carries no 7-day TVL change for this protocol, so size the first deposit as a test.",
  "With no 7-day trend in the snapshot, the first deposit is a probe — small, and only once you have used the product.",
];

const CHAIN_SINGLE: string[] = [
  "It runs on {chain} only, so all of the activity happens on that one chain.",
  "Everything here lives on {chain} — one chain, one place to build the footprint.",
];
const CHAIN_MULTI: string[] = [
  "It runs on {chains_n} chains — do the work on {chain}, its main chain, where the deepest activity is.",
  "With {chains_n} chains live, use {chain} for the position; that is where the protocol's main activity sits.",
];

const AGE_NEW: string[] = [
  "It has listed {age} with no token — early, so the footprint you build now is the whole record.",
  "Only {age} on the board with no token, so an early position is still cheap to build.",
];
const AGE_ESTABLISHED: string[] = [
  "It has run {age} with no token — long enough to be real, still early enough to matter.",
  "After {age} with no token, the protocol is proven — the position you build now joins a real record.",
];
const AGE_VETERAN: string[] = [
  "It has listed {age} with no token — one of the longest-running names on this board, so a position here is a bet on a launch long in the making.",
  "{age} with no token is a long wait; the protocols that wait longest tend to reward the holders who stayed.",
];

const TVL_CLAUSES: Record<TvlTier, string[]> = {
  whale: [
    "A {tvl} pool is a big target — the separate wallet matters more here than anywhere.",
    "With {tvl} in the pool, assume it is watched: keep the farming wallet isolated and small.",
  ],
  large: [
    "A {tvl} pool is large enough to be a target and small enough to move — the separate wallet is not optional.",
    "At {tvl} of TVL, the protocol is established — and established pools are the ones attackers study.",
  ],
  mid: [
    "A {tvl} pool is mid-sized: real, but young enough that the safety basics still decide everything.",
    "With {tvl} in the pool, the safety rules are simple — official app, separate wallet, minimum approvals.",
  ],
  small: [
    "A {tvl} pool is small, so a single exploit would hurt more — keep the deposit small and the wallet separate.",
    "Small pools fail quietly: at {tvl} of TVL, the deposit stays small and the wallet stays separate.",
  ],
};

const WATCHLIST_ON: string[] = [
  "It is one of the 40 watchlist names on this radar, so it is already on the shortlist the market watches.",
  "Being on the 40-name watchlist means this one is already watched — the position is still early, but it is not a secret.",
];
const WATCHLIST_OFF: string[] = [
  "It sits below the watchlist — the early positions are exactly the ones the watchlist has not caught yet.",
  "It is not on the 40-name watchlist, which is why the position is still cheap to build.",
];

const LAUNCH_VALUE_CLAUSE: string[] = [
  "The radar prices a launch here at {implied} — worth a calendar reminder and gas kept ready.",
  "A launch the radar prices at {implied} is worth preparing for: gas ready, record kept, rules read.",
  "The radar's launch multiple here is {multiple}×, pricing a launch at {implied} — the claim window is the moment that number becomes real.",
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

// ---- per-category playbooks: two core variants, two repeat variants each ----
// Variant A and B take different angles on the same category action, so two
// protocols in one category do not read the same sentence even before the
// data clauses are added. Every variant carries the protocol's own deposit
// size, TVL and implied value where they change the advice.

interface Playbook {
  core: string[];
  repeat: string[];
}

const PLAYBOOKS: Record<string, Playbook> = {
  "Risk Curators": {
    core: [
      "Deposit {deposit} of stablecoins or ETH into {name}'s curated vault on {chain} — the deposit is the on-chain footprint a future distribution would read. The radar prices a launch here at {implied}.",
      "Pick the {name} vault on {chain} whose strategy you actually understand and deposit {deposit} — a small, deliberate position in a {tvl} pool, not the biggest vault on the page. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Top up or rebalance the vault once a month and leave the position open for at least 90 days — distributions usually reward age, not one-day deposits. Each top-up is one transaction, roughly $2–$10 in gas on {chain}.",
      "Add a small top-up only when the vault's strategy changes or a new vault opens — two or three thoughtful top-ups over 90 days beat a monthly autopilot. About $2–$10 in gas per top-up on {chain}.",
    ],
  },
  "Onchain Capital Allocator": {
    core: [
      "Allocate {deposit} into {name}'s vault on {chain}, choosing the strategy you understand over the largest one — the allocation is the position a launch would reward. The radar prices a launch here at {implied}.",
      "Open a {deposit} allocation with {name} on {chain} and keep the receipt transaction hash — proof of an early allocator position, sized small against {tvl} of TVL. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Review the vault's allocation once a month and add a small top-up if the strategy still fits — steady allocators read better than one-off deposits. One top-up a month, ~$2–$10 in gas on {chain}.",
      "Rebalance only when the allocation drifts: check monthly, move money only when the strategy no longer fits. A quiet, steady allocation over 90 days is the record you want.",
    ],
  },
  Lending: {
    core: [
      "Supply {deposit} of a major asset (ETH or a stablecoin) to {name} on {chain} and, if you are comfortable, borrow up to 40% of it — supplying plus borrowing is the activity lending distributions have counted.",
      "Lend {deposit} on {name} on {chain} and leave the borrow alone for the first month — a clean supply position in a {tvl} market, with no liquidation risk while you learn the rates.",
    ],
    repeat: [
      "Keep the supply open and repay or top up the borrow once a month so the position never gets liquidated — a position that survives 90 days counts more than a weekend one. Budget ~$3–$10 in gas per adjustment.",
      "Check the health factor weekly and top up collateral the moment it slips — one liquidation wipes the record, so the job is keeping the position alive for 90 days, not growing it.",
    ],
  },
  Dexs: {
    core: [
      "Swap {deposit} through {name} on {chain}, then add the same amount as liquidity in its largest pool — trading volume plus LP time is what DEX distributions have counted. Keep the LP open at least 60 days.",
      "Add {deposit} as liquidity to {name}'s deepest pool on {chain} first, then trade $25–$100 a week through it — the LP is the position, the weekly swaps are the activity. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Trade once a week ($25–$100 a trade) and collect the pool fees monthly — weekly activity over months beats one big day. Each swap is one transaction, about $1–$5 in gas on {chain}.",
      "Keep the LP open and route one real swap a week through the pool — the fees compound, the volume accrues, and the position ages. Collect fees monthly, not daily.",
    ],
  },
  RWA: {
    core: [
      "Deposit {deposit} of stablecoins into {name}'s tokenised-asset vault on {chain} — RWA distributions have rewarded depositors, not spectators. Read the redemption terms before you deposit; they decide how fast you can exit.",
      "Buy into {name}'s tokenised asset on {chain} with {deposit} and read the asset backing first — the yield is real-world, so the paperwork matters more than the APY. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Hold the position for at least 90 days and reinvest the yield monthly — RWA snapshots reward holding time. One reinvestment a month, ~$2–$8 in gas on {chain}.",
      "Reinvest the yield the day it lands each month and never let the position sit idle — in RWA, the holding streak is the whole story. One transaction a month, ~$2–$8 in gas.",
    ],
  },
  Yield: {
    core: [
      "Deposit {deposit} into {name}'s highest-TVL yield vault on {chain} — with {tvl} of TVL, start with the vault that already has the deepest liquidity. Note any lock-up before you commit.",
      "Choose {name}'s vault on {chain} by TVL depth, not advertised APY, and deposit {deposit} — the deepest vault in a {tvl} protocol is the one that survives a bad week.",
    ],
    repeat: [
      "Compound the yield back into the vault once a month and keep the position open for 90 days — compounding is the activity yield snapshots can see. One transaction a month, ~$2–$8 in gas on {chain}.",
      "Let the yield stack for a full month, then compound it in one transaction — twelve transactions a year, each one a dated proof you were still there. About $2–$8 in gas each.",
    ],
  },
  Derivatives: {
    core: [
      "Open a small perps position on {name} on {chain} — $50–$150 of margin, 2x leverage at most, and a stop-loss set before you open it. Size it so a bad week cannot wipe you out.",
      "Trade {name} on {chain} with $50–$150 of margin and a stop-loss on every position — volume is the footprint here, but only volume you can afford to lose. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Trade once a week in the same small size and close every position within the week — steady weekly volume over 2–3 months reads better than one large trade. Each round trip is two transactions, about $2–$8 in gas on {chain}.",
      "Cap yourself at one small trade a week and a hard weekly loss limit — the record you want is 'traded every week for three months', not 'blew up once'. Two transactions per round trip.",
    ],
  },
  "Basis Trading": {
    core: [
      "Deposit {deposit} into {name}'s basis vault on {chain} — the vault's delta-neutral yield is the product, and depositors are the users a launch would reward. Read how the vault hedges before you deposit.",
      "Put {deposit} in {name}'s basis vault on {chain} and check the funding-rate report first — basis returns move with funding, so know the rate before you commit. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Leave the deposit in place for at least 90 days and check the vault's funding-rate report monthly — basis returns move with funding, and a position held through a full cycle counts more.",
      "Check the funding rate every month and exit only if it stays negative for two months running — a basis position that survives a full funding cycle is the one distributions remember.",
    ],
  },
  CDP: {
    core: [
      "Lock $200–$500 of ETH or a liquid staking token as collateral in {name} on {chain} and mint up to 40% of its value in the protocol's stablecoin — minting plus holding is the activity CDP distributions have counted.",
      "Mint against {deposit} of collateral on {name} on {chain}, keeping the ratio above 200% from day one — a small, safe CDP position in a {tvl} protocol beats a large one that liquidates.",
    ],
    repeat: [
      "Keep the collateral ratio above 200% and top it up whenever ETH drops 15% — a position that never gets liquidated over 90 days is worth more than a bigger one that blows up. One top-up when needed, ~$3–$10 in gas.",
      "Set a price alert 20% below your entry and top up the moment it fires — in a CDP, the only job is never getting liquidated, and 90 days clean is the record.",
    ],
  },
  "Yield Aggregator": {
    core: [
      "Deposit {deposit} into {name}'s auto-compounding vault on {chain} — the aggregator does the compounding, your job is to hold the position. Pick the vault with the deepest TVL, not the highest advertised APY.",
      "Let {name} compound for you: deposit {deposit} into its auto-compounding vault on {chain} and leave it alone — the strategy is the vault's, the holding time is yours.",
    ],
    repeat: [
      "Leave the vault alone for 90 days and check the harvest reports monthly — auto-compounders reward holding time, and withdrawing early resets the clock. One check a month, about 5 minutes.",
      "Do nothing for 90 days except read the monthly harvest report — the aggregator's whole pitch is that your inactivity is the strategy. One 5-minute check a month.",
    ],
  },
  "Prediction Market": {
    core: [
      "Trade $20–$100 on two or three live markets on {name} — small stakes across several markets, not one big bet. Set a weekly loss limit and keep it.",
      "Take small positions across three live markets on {name} with $20–$100 total — breadth beats size in prediction markets, and the radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Trade once a week in the same small size for 2–3 months — regular activity across many markets reads better than a single large position. Budget $20–$50 a week in stakes, plus ~$1–$5 in gas per trade.",
      "Resolve your positions the week the market closes and roll the stake into a new market — a trader who settles and re-enters every week leaves a much longer trail than one who holds one bet.",
    ],
  },
  Chain: {
    core: [
      "Bridge $50–$200 to {name}'s chain and use its flagship app — a swap or a deposit on the chain itself. Native activity is the footprint a chain launch would reward.",
      "Use {name}'s chain directly with $50–$200: bridge in, then transact on its flagship app the same day — a bridge without on-chain activity reads as a tourist, not a user.",
    ],
    repeat: [
      "Come back once a week and transact on the chain — a swap, a deposit, a vote — for 2–3 months. Regular on-chain activity over time reads better than a single bridge in and out. About $1–$5 in gas per visit.",
      "Use a different native app each week for two months — the chain's own apps are the footprint, and breadth across them is what a chain distribution counts.",
    ],
  },
  "Staking Pool": {
    core: [
      "Stake {deposit} with {name}'s pool on {chain} and hold the receipt token — stakers are the users a launch would reward, and the receipt is the proof.",
      "Stake {deposit} through {name} on {chain} and keep the receipt working in one DeFi position — a staked receipt that also earns elsewhere is two footprints for one deposit.",
    ],
    repeat: [
      "Hold the receipt for at least 90 days and restake the rewards monthly so the position keeps growing — a held, growing stake reads better than a stake that is withdrawn in week one. One restake a month, ~$2–$8 in gas.",
      "Restake every reward the moment it lands, monthly at least — the stake should be visibly growing every month for 90 days, not flat.",
    ],
  },
  "Liquidity Manager": {
    core: [
      "Deposit {deposit} into {name}'s managed liquidity vault on {chain} — the manager rebalances the range for you, your job is to hold the position. Pick the vault with the deepest TVL.",
      "Hand {name} {deposit} on {chain} and let its manager run the range — managed liquidity rewards holders who do not panic-rebalance, and the radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Leave the vault alone for 60–90 days and check the rebalance reports monthly — managed liquidity rewards holding time, and withdrawing early resets the clock. One check a month, about 5 minutes.",
      "Read the rebalance report monthly but touch nothing unless the range has sat out of range for two weeks — in managed liquidity, patience is the position.",
    ],
  },
  "Leveraged Farming": {
    core: [
      "Open a small leveraged farm on {name} on {chain} — $50–$150, 2x leverage at most, with a stop in mind before you open it. Farming volume is the footprint, but size it so a bad week cannot wipe you out.",
      "Farm {name} on {chain} at 2x at most with $50–$150 — harvest weekly, and never let one farm hold more than you can afford to lose. The radar prices a launch here at {implied}.",
    ],
    repeat: [
      "Harvest the farm rewards weekly and re-deposit half of them — steady harvesting over 2–3 months reads better than one large deposit. One harvest a week, about $2–$8 in gas on {chain}.",
      "Harvest weekly, bank half, re-deposit half — the split keeps the farm growing while the banked half caps your downside. One harvest a week, 5 minutes each time.",
    ],
  },
  Indexes: {
    core: [
      "Buy {deposit} of {name}'s index token on {chain} and hold it — index holders are the users a launch would reward. Read what the index holds before you buy so you know the exposure.",
      "Hold {name}'s index on {chain} with a {deposit} first buy — one token, the whole basket, and a holder record that is easy for a distribution to read.",
    ],
    repeat: [
      "Hold the index for at least 90 days and add a small top-up monthly if the composition still fits — steady holders read better than flippers. One top-up a month, ~$2–$8 in gas on {chain}.",
      "Check the index composition monthly and top up only when it still matches your thesis — a holder who rebalances with the index is a holder who understands it.",
    ],
  },
  "Collateral Markets": {
    core: [
      "Supply {deposit} of collateral to {name} on {chain} and, if you are comfortable, borrow up to 40% against it — supplying plus borrowing is the activity these markets count.",
      "Post {deposit} of collateral on {name} on {chain} and borrow nothing for the first month — a clean supply record first, leverage only once the position has aged.",
    ],
    repeat: [
      "Keep the position healthy for 90 days and adjust the collateral once a month so it never nears liquidation — a position that survives counts more than a bigger one that blows up. One adjustment a month, ~$3–$10 in gas.",
      "Watch the liquidation price weekly and add collateral the moment it gets within 25% — surviving 90 days without a scare is the entire record here.",
    ],
  },
  Insurance: {
    core: [
      "Buy $50–$150 of cover from {name} on {chain} for a protocol you already use — cover buyers are the users an insurance launch would reward, and the policy is the proof.",
      "Cover a position you already hold with a $50–$150 policy from {name} on {chain} — real cover on a real position, not a policy bought for the sake of it.",
    ],
    repeat: [
      "Keep the cover active and renew it before it lapses — continuous cover over 90 days reads better than a policy bought once and left to expire. One renewal when due, ~$2–$8 in gas on {chain}.",
      "Renew the policy a week before it lapses, every time, for three months — unbroken cover is the record; a gap in cover is a gap in the story.",
    ],
  },
  Restaking: {
    core: [
      "Restake {deposit} through {name} on {chain} and hold the receipt — restakers are the users a launch would reward. Read the slashing terms before you commit.",
      "Restake {deposit} with {name} on {chain}, then put the receipt to work in one DeFi position — a held receipt plus one active use reads better than a receipt sitting idle.",
    ],
    repeat: [
      "Hold the receipt for at least 90 days and use it in one DeFi position so it keeps working — a held receipt plus one active use reads better than a receipt sitting idle. One extra transaction, ~$2–$8 in gas.",
      "Move the receipt into a second position after a month — restaked once, used twice, held for 90 days. One extra transaction, and the receipt never sits idle.",
    ],
  },
};

const GENERIC: Playbook = {
  core: [
    "Use {name}'s main product on {chain} with {deposit} — deposit, supply or trade, whichever the protocol is built for — and keep the position open. Real usage is the footprint a launch would reward.",
    "Do the one thing {name} is built for on {chain} with {deposit}, and do it properly — a real position in a {tvl} protocol, held, not a one-click visit. The radar prices a launch here at {implied}.",
  ],
  repeat: [
    "Come back once a week for 2–3 months and use the product again in the same small size — steady weekly activity counts more than a single visit. Each visit is one or two transactions, about $1–$10 in gas on {chain}.",
    "Return weekly for two months and use a different feature each time — breadth of use is the footprint when a product has more than one thing to do. Under 10 minutes a visit.",
  ],
};

// ---- track / safety / launch: four variants each, data clause appended ----

const TRACK: string[] = [
  "Check {name}'s points or rewards page once a week (5 minutes) and screenshot your position each month — if the protocol opens a points program, join it the same week it appears, not months later.",
  "Follow {name}'s official announcements once a week and put any snapshot or points date in a calendar — distributions are usually announced with a deadline, and a missed deadline is a missed allocation.",
  "Watch {name}'s TVL on a public dashboard once a week — it is {tvl} today, and the week it jumps is usually the week something is announced. Note the number monthly so the trend is visible.",
  "Join {name}'s official community channel and read it weekly — governance votes and points news surface there first, days before they reach the wider market. Ten minutes a week, no transaction needed.",
];

const SAFETY: string[] = [
  "Use only the official {name} app — never a link from a DM, a search ad or a lookalike domain. Approve only the exact token and amount, revoke the approval after you exit, and never type your seed phrase anywhere.",
  "Do this from a separate farming wallet holding only what you can afford to lose — never your main wallet. If {name} is ever exploited, the damage stops at that one wallet.",
  "Before the first deposit, check {name}'s audit and whether the contracts are upgradeable — a {tvl} pool with a fresh audit reads differently from one with none. Ten minutes of reading before any money moves.",
  "Approve the minimum token amount {name} needs and revoke it the week you exit — approvals left open are the quiet way money leaves. One revoke transaction, ~$2–$5 in gas on {chain}.",
];

const LAUNCH: string[] = [
  "If {name} announces a token, expect a claim window of days, not months — keep $20–$50 of gas on {chain} ready, claim in the first 48 hours, and check whether the claim vests before you sell any of it.",
  "If {name} launches, read the claim rules before you claim: check the vesting schedule, the claim deadline and whether unclaimed tokens are forfeited, then claim early and keep the gas ready on {chain}.",
  "When {name} announces, check the eligibility criteria against your own record first — the positions that count are usually the ones held 90 days, and the radar prices a launch here at {implied}.",
  "Keep a record of every {name} transaction hash and date from today — if a claim asks for proof of activity, the record is the answer, and the claim window will not wait while you reconstruct it.",
];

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
  const safety = fill(pick(SAFETY, c.slug, "safety"), x);
  const tvlClause = fill(pick(tvlClauses(c), c.slug, "tvl-clause"), x);
  const launch = fill(pick(LAUNCH, c.slug, "launch"), x);
  const launchClause = fill(
    pick([...ageClauses(c), ...LAUNCH_VALUE_CLAUSE], c.slug, "launch-clause"),
    x,
  );
  const bases = [core, repeat, track, safety, launch];
  const composed = [
    `${core} ${coreClause}`,
    `${repeat} ${ageClause} A launch here is priced at ${x.implied} on this radar.`,
    `${track} ${wlClause}`,
    `${safety} ${tvlClause}`,
    `${launch} ${launchClause}`,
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
