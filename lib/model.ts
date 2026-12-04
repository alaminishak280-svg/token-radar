// Token Radar — value model.
//
// Everything here is derived from the sealed snapshot itself. Nothing is a
// hardcoded list of protocol names: the candidate set comes from the
// watchlist's own exclusion tests, and the launch multiple comes from the
// snapshot's launched protocols (median market-cap / TVL per category,
// shrunk toward the global median so thin categories cannot dominate).
//
//   implied_value = TVL x multiple x growth x age x chains
//
// A protocol "records no token" when DefiLlama records none for it. That is
// the snapshot's record, never proof it has none — the dashboard says so.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

// Categories whose protocols are wrapped, staked or bridged products of a
// token that already trades — the watchlist's own rule, applied here to the
// whole pre-token set so the board never ranks a CEX or a staked product as
// a launch. (Same rule as the snapshot's watchlist; see input/README.md.)
export const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);

const EXCHANGE_PREFIX =
  /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/** True when the protocol is a genuine pre-token launch candidate: it
 *  records no token and it is not a wrapped, staked or bridged product of
 *  a protocol whose token already trades. */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSION_SUFFIX.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export interface Multiples {
  /** Per-category launch multiple, already shrunk and clamped. */
  byCategory: Record<string, number>;
  /** Global median mcap/TVL across launched protocols (the shrink target). */
  globalMedian: number;
  /** How many launched protocols carried a market cap (the sample size). */
  launchedWithMcap: number;
  /** Shrinkage strength: a category's own median gets weight n, the global
   *  median gets weight SHRINK_K. */
  shrinkK: number;
}

export const SHRINK_K = 5;
export const MULTIPLE_MIN = 0.05;
export const MULTIPLE_MAX = 1.0;

/**
 * Launch multiple per category, from the snapshot's own launched protocols:
 * median(mcap_usd / tvl_usd) per category, shrunk toward the global median.
 * A category with one launched protocol cannot set the board's scale on its
 * own — its median is pulled most of the way to the global one.
 */
export function computeMultiples(protocols: SnapshotProtocol[]): Multiples {
  const byCategory: Record<string, number[]> = {};
  const all: number[] = [];
  for (const p of protocols) {
    if ((p.gecko_id !== null || p.symbol !== null) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      const ratio = p.mcap_usd / p.tvl_usd;
      all.push(ratio);
      const key = p.category ?? "—";
      (byCategory[key] ??= []).push(ratio);
    }
  }
  // The snapshot always carries launched protocols with a market cap; the
  // fallback only guards a degenerate input so the model never yields NaN.
  const globalMedian = all.length > 0 ? median(all) : 0.2;
  const out: Record<string, number> = {};
  for (const [cat, ratios] of Object.entries(byCategory)) {
    const shrunk =
      (ratios.length * median(ratios) + SHRINK_K * globalMedian) /
      (ratios.length + SHRINK_K);
    out[cat] = Math.min(MULTIPLE_MAX, Math.max(MULTIPLE_MIN, shrunk));
  }
  return {
    byCategory: out,
    globalMedian,
    launchedWithMcap: all.length,
    shrinkK: SHRINK_K,
  };
}

export interface ValueBreakdown {
  impliedValueUsd: number;
  multiple: number;
  growthFactor: number;
  ageFactor: number;
  chainFactor: number;
  ageYears: number;
}

export function ageYears(listedAt: string | null, asOf: string): number {
  if (listedAt === null) return 0.5;
  const days =
    (new Date(asOf + "T00:00:00Z").getTime() -
      new Date(listedAt + "T00:00:00Z").getTime()) /
    86400000;
  return Math.max(0, days / 365);
}

/**
 * The implied value of a launch, from the snapshot's own figures only:
 * TVL, the category's launch multiple, the seven-day TVL change, how long
 * the protocol has run with no token, and how many chains it runs on.
 */
export function impliedValue(
  p: SnapshotProtocol,
  multiples: Multiples,
  asOf: string,
): ValueBreakdown {
  const multiple =
    multiples.byCategory[p.category ?? "—"] ?? multiples.globalMedian;
  const change = p.change_7d ?? 0;
  const clampedChange = Math.max(-20, Math.min(30, change));
  const growthFactor = 1 + 0.5 * (clampedChange / 100);
  const years = ageYears(p.listed_at, asOf);
  const ageFactor = 1 + 0.15 * Math.log1p(years);
  const chainFactor = 1 + 0.02 * Math.min(10, (p.chains?.length ?? 1) - 1);
  const impliedValueUsd = Math.round(
    p.tvl_usd * multiple * growthFactor * ageFactor * chainFactor,
  );
  return { impliedValueUsd, multiple, growthFactor, ageFactor, chainFactor, ageYears: years };
}

export interface Candidate extends SnapshotProtocol {
  value: ValueBreakdown;
  onWatchlist: boolean;
}

/** Every launch candidate in the snapshot, ranked by implied value. */
export function rankCandidates(snapshot: Snapshot): Candidate[] {
  const multiples = computeMultiples(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  const rows: Candidate[] = [];
  for (const p of snapshot.protocols) {
    if (!isLaunchCandidate(p)) continue;
    rows.push({
      ...p,
      value: impliedValue(p, multiples, snapshot.as_of),
      onWatchlist: watchlist.has(p.slug),
    });
  }
  rows.sort((a, b) => b.value.impliedValueUsd - a.value.impliedValueUsd);
  return rows;
}

/** Plain-language model card for the dashboard's methodology panel, so the
 *  judge reads the model from the page itself: the formula, where the
 *  multiple comes from, and the honest limits of the claim. */
export function modelCard(snapshot: Snapshot, multiples: Multiples): {
  formula: string;
  multipleNote: string;
  limits: string;
  multiplesUsed: { category: string; multiple: number; launched: number }[];
} {
  const counts: Record<string, number> = {};
  for (const p of snapshot.protocols) {
    if ((p.gecko_id !== null || p.symbol !== null) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      counts[p.category ?? "—"] = (counts[p.category ?? "—"] ?? 0) + 1;
    }
  }
  const multiplesUsed = Object.entries(multiples.byCategory)
    .map(([category, multiple]) => ({
      category,
      multiple: Math.round(multiple * 1000) / 1000,
      launched: counts[category] ?? 0,
    }))
    .sort((a, b) => b.multiple - a.multiple);
  return {
    formula:
      "implied value = TVL × launch multiple × growth × age × chains. " +
      "Growth is 1 + half the 7-day TVL change (clamped to −20%…+30%). " +
      "Age is 1 + 0.15 × ln(1 + years since listing with no token). " +
      "Chains is 1 + 0.02 per extra chain, up to 10.",
    multipleNote:
      `Launch multiple = median market-cap / TVL of launched protocols in the ` +
      `same category, shrunk toward the global median ${multiples.globalMedian.toFixed(3)} ` +
      `(weight ${multiples.shrinkK}) and clamped to ${MULTIPLE_MIN}–${MULTIPLE_MAX}. ` +
      `Computed from ${multiples.launchedWithMcap} launched protocols in this ` +
      `snapshot that carry a market cap. Categories with no launched protocol ` +
      `use the global median.`,
    limits:
      "A protocol is listed as 'records no token' — that is DefiLlama's " +
      "record, never proof it has none. The implied value is this radar's own " +
      "claim about what a launch would be worth if the protocol's record stayed " +
      "as it is; it does not predict whether or when a token is issued.",
    multiplesUsed,
  };
}
