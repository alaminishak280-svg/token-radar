// Token Radar — farm plans.
//
// Every board row carries 5 concrete steps: what to do, what it costs, how
// long it takes. Steps are generated from the protocol's own data — its
// category, its main chain, its name, its TVL — through per-category
// playbooks, so a lending farm reads like lending and a DEX farm reads like
// a DEX. Nothing here names a protocol by hand; the playbook is chosen by
// category and every slot is filled from the snapshot row.

import type { Candidate } from "./model.ts";

export function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2).replace(/\.00$/, "")}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

interface Playbook {
  core: string;
  repeat: string;
}

const PLAYBOOKS: Record<string, Playbook> = {
  "Risk Curators": {
    core: "Deposit $100–$500 of stablecoins or ETH into {name}'s curated vault on {chain} — the deposit is the on-chain footprint a future distribution would read. {name} already holds {tvl} of TVL, so size your first deposit small and learn the vault first. Budget ~$5–$20 in gas.",
    repeat:
      "Top up or rebalance the vault once a month and leave the position open for at least 90 days — distributions usually reward age, not one-day deposits. Each top-up is one transaction, roughly $2–$10 in gas on {chain}, and takes about 5 minutes.",
  },
  "Onchain Capital Allocator": {
    core: "Allocate $100–$500 into {name}'s vault on {chain} — pick the vault whose strategy you understand, not the biggest one. The allocation is the position a launch would reward. Budget ~$5–$20 in gas for the deposit, and keep the receipt transaction hash.",
    repeat:
      "Review the vault's allocation once a month and add a small top-up if the strategy still fits — steady allocators read better than one-off deposits. One top-up a month, ~$2–$10 in gas on {chain}, about 5 minutes each time.",
  },
  Lending: {
    core: "Supply $100–$300 of a major asset (ETH or a stablecoin) to {name} on {chain} and, if you are comfortable, borrow up to 40% of it — supplying plus borrowing is the activity lending distributions have counted. Two transactions, roughly $5–$25 in gas on {chain}.",
    repeat:
      "Keep the supply open and repay or top up the borrow once a month so the position never gets liquidated — a position that survives 90 days counts more than a weekend one. Budget ~$3–$10 in gas per adjustment and 10 minutes a month.",
  },
  Dexs: {
    core: "Swap $50–$200 through {name} on {chain}, then add the same amount as liquidity in its largest pool — trading volume plus LP time is what DEX distributions have counted. Two transactions, roughly $3–$15 in gas; keep the LP open for at least 60 days.",
    repeat:
      "Trade once a week ($25–$100 a trade) and collect the pool fees monthly — weekly activity over months beats one big day. Each swap is one transaction, about $1–$5 in gas on {chain}, and takes under 2 minutes.",
  },
  RWA: {
    core: "Deposit $100–$500 of stablecoins into {name}'s tokenised-asset vault on {chain} — RWA distributions have rewarded depositors, not spectators. One deposit, roughly $5–$20 in gas; read the asset's redemption terms before you deposit, they decide how fast you can exit.",
    repeat:
      "Hold the position for at least 90 days and reinvest the yield monthly — RWA snapshots reward holding time. One reinvestment a month, ~$2–$8 in gas on {chain}, about 5 minutes.",
  },
  Yield: {
    core: "Deposit $100–$300 into {name}'s highest-TVL yield vault on {chain} — {name} holds {tvl} of TVL, so start with the vault that already has the deepest liquidity. One deposit, roughly $3–$15 in gas; note the vault's lock-up, if any, before you commit.",
    repeat:
      "Compound the yield back into the vault once a month and keep the position open for 90 days — compounding is the activity yield snapshots can see. One transaction a month, ~$2–$8 in gas on {chain}, about 5 minutes.",
  },
  Derivatives: {
    core: "Open a small perps position on {name} on {chain} — $50–$150 of margin, 2x leverage at most, and a stop-loss set before you open it. Trading volume is the footprint here, but size it so a bad week cannot wipe you out. Budget ~$3–$10 in gas for the open.",
    repeat:
      "Trade once a week in the same small size and close every position within the week — steady weekly volume over 2–3 months reads better than one large trade. Each round trip is two transactions, about $2–$8 in gas on {chain}.",
  },
  "Basis Trading": {
    core: "Deposit $100–$300 into {name}'s basis vault on {chain} — the vault's delta-neutral yield is the product, and depositors are the users a launch would reward. One deposit, roughly $5–$20 in gas; read how the vault hedges before you deposit.",
    repeat:
      "Leave the deposit in place for at least 90 days and check the vault's funding-rate report monthly — basis returns move with funding, and a position held through a full cycle counts more. One check a month, about 10 minutes.",
  },
  CDP: {
    core: "Lock $200–$500 of ETH or a liquid staking token as collateral in {name} on {chain} and mint up to 40% of its value in the protocol's stablecoin — minting plus holding is the activity CDP distributions have counted. Two transactions, roughly $5–$25 in gas on {chain}.",
    repeat:
      "Keep the collateral ratio above 200% and top it up whenever ETH drops 15% — a position that never gets liquidated over 90 days is worth more than a bigger one that blows up. One top-up when needed, ~$3–$10 in gas, 5 minutes.",
  },
  "Yield Aggregator": {
    core: "Deposit $100–$300 into {name}'s auto-compounding vault on {chain} — the aggregator does the compounding, your job is to hold the position. One deposit, roughly $3–$15 in gas; pick the vault with the deepest TVL, not the highest advertised APY.",
    repeat:
      "Leave the vault alone for 90 days and check the harvest reports monthly — auto-compounders reward holding time, and withdrawing early resets the clock. One check a month, about 5 minutes, no transaction needed.",
  },
  "Prediction Market": {
    core: "Trade $20–$100 on two or three live markets on {name} — small stakes across several markets, not one big bet. Market activity is the footprint here. Each trade is one transaction, about $1–$5 in gas on {chain}; set a weekly loss limit and keep it.",
    repeat:
      "Trade once a week in the same small size for 2–3 months — regular activity across many markets reads better than a single large position. Budget $20–$50 a week in stakes, plus ~$1–$5 in gas per trade.",
  },
  Chain: {
    core: "Bridge $50–$200 to {name}'s chain and use its flagship app — a swap or a deposit on the chain itself. Native activity is the footprint a chain launch would reward. One bridge plus one use, roughly $5–$25 in gas and bridge fees combined.",
    repeat:
      "Come back once a week and transact on the chain — a swap, a deposit, a vote — for 2–3 months. Regular on-chain activity over time reads better than a single bridge in and out. About $1–$5 in gas per visit on {chain}.",
  },
  "Staking Pool": {
    core: "Stake $100–$300 with {name}'s pool on {chain} and hold the receipt token — stakers are the users a launch would reward, and the receipt is the proof. One transaction, roughly $3–$10 in gas.",
    repeat:
      "Hold the receipt for at least 90 days and restake the rewards monthly so the position keeps growing — a held, growing stake reads better than a stake that is withdrawn in week one. One restake a month, ~$2–$8 in gas.",
  },
  "Liquidity Manager": {
    core: "Deposit $100–$300 into {name}'s managed liquidity vault on {chain} — the manager rebalances the range for you, your job is to hold the position. One deposit, roughly $3–$15 in gas; pick the vault with the deepest TVL.",
    repeat:
      "Leave the vault alone for 60–90 days and check the rebalance reports monthly — managed liquidity rewards holding time, and withdrawing early resets the clock. One check a month, about 5 minutes.",
  },
  "Leveraged Farming": {
    core: "Open a small leveraged farm on {name} on {chain} — $50–$150, 2x leverage at most, with a stop in mind before you open it. Farming volume is the footprint, but size it so a bad week cannot wipe you out. Budget ~$3–$10 in gas.",
    repeat:
      "Harvest the farm rewards weekly and re-deposit half of them — steady harvesting over 2–3 months reads better than one large deposit. One harvest a week, about $2–$8 in gas on {chain}, 5 minutes each time.",
  },
  Indexes: {
    core: "Buy $100–$300 of {name}'s index token on {chain} and hold it — index holders are the users a launch would reward. One purchase, roughly $3–$15 in gas; read what the index holds before you buy so you know the exposure.",
    repeat:
      "Hold the index for at least 90 days and add a small top-up monthly if the composition still fits — steady holders read better than flippers. One top-up a month, ~$2–$8 in gas on {chain}.",
  },
  "Collateral Markets": {
    core: "Supply $100–$300 of collateral to {name} on {chain} and, if you are comfortable, borrow up to 40% against it — supplying plus borrowing is the activity these markets count. Two transactions, roughly $5–$25 in gas.",
    repeat:
      "Keep the position healthy for 90 days and adjust the collateral once a month so it never nears liquidation — a position that survives counts more than a bigger one that blows up. One adjustment a month, ~$3–$10 in gas.",
  },
  Insurance: {
    core: "Buy $50–$150 of cover from {name} on {chain} for a protocol you already use — cover buyers are the users an insurance launch would reward, and the policy is the proof. One purchase, roughly $3–$10 in gas.",
    repeat:
      "Keep the cover active and renew it before it lapses — continuous cover over 90 days reads better than a policy bought once and left to expire. One renewal when due, ~$2–$8 in gas on {chain}.",
  },
  Restaking: {
    core: "Restake $100–$300 through {name} on {chain} and hold the receipt — restakers are the users a launch would reward. One transaction, roughly $3–$10 in gas; read the slashing terms before you commit.",
    repeat:
      "Hold the receipt for at least 90 days and use it in one DeFi position so it keeps working — a held receipt plus one active use reads better than a receipt sitting idle. One extra transaction, ~$2–$8 in gas.",
  },
};

const GENERIC: Playbook = {
  core: "Use {name}'s main product on {chain} with $100–$300 — deposit, supply or trade, whichever the protocol is built for — and keep the position open. Real usage is the footprint a launch would reward. Budget ~$3–$15 in gas for the first transaction.",
  repeat:
    "Come back once a week for 2–3 months and use the product again in the same small size — steady weekly activity counts more than a single visit. Each visit is one or two transactions, about $1–$10 in gas on {chain}, and takes under 10 minutes.",
};

const TRACK: string[] = [
  "Check {name}'s points or rewards page once a week (5 minutes) and screenshot your position each month — if the protocol opens a points program, join it the same week it appears, not months later.",
  "Follow {name}'s official announcements once a week and note any snapshot or points dates in a calendar — distributions are usually announced with a deadline, and a missed deadline is a missed allocation.",
];

const SAFETY: string[] = [
  "Use only the official {name} app — never a link from a DM, a search ad or a lookalike domain. Approve only the exact token and amount, revoke the approval after you exit, and never type your seed phrase anywhere.",
  "Do this from a separate farming wallet holding only what you can afford to lose — never your main wallet. If {name} is ever exploited, the damage stops at that one wallet.",
];

const LAUNCH: string[] = [
  "If {name} announces a token, expect a claim window of days, not months — keep $20–$50 of gas on {chain} ready, claim in the first 48 hours, and check whether the claim vests before you sell any of it.",
  "If {name} launches, read the claim rules before you claim: check the vesting schedule, the claim deadline and whether unclaimed tokens are forfeited, then claim early and keep the gas ready on {chain}.",
];

function fill(template: string, c: Candidate): string {
  return template
    .replaceAll("{name}", c.name)
    .replaceAll("{chain}", c.chains[0] ?? "its main chain")
    .replaceAll("{tvl}", fmtUsd(c.tvl_usd));
}

function variant(slug: string, n: number): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  return h % n;
}

/** Five concrete farm steps for a protocol, each 20–600 characters. */
export function farmSteps(c: Candidate): string[] {
  const book = PLAYBOOKS[c.category ?? ""] ?? GENERIC;
  const v = variant(c.slug, 2);
  return [
    fill(book.core, c),
    fill(book.repeat, c),
    fill(TRACK[v], c),
    fill(SAFETY[v], c),
    fill(LAUNCH[v], c),
  ];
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
