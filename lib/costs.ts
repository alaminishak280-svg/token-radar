// Token Radar v2 — costed farm verdicts.
//
// Every farm plan costs real money (gas) and real time, so every board row
// carries a verdict net of those costs. The numbers below are stated
// assumptions, printed on the dashboard next to the verdicts — not hidden
// constants:
//
//   - Gas: $6.00 per transaction on Ethereum, $0.10 on Solana, $1.50 on
//     every other chain (typical November 2026 levels). A 5-step plan is
//     5 transactions on the protocol's main chain.
//   - Time: 45 minutes setup, 10 minutes per transaction, 45 minutes of
//     monitoring, plus 15 minutes per extra chain.
//   - Deposit: the plan's capital at risk by TVL tier ($50–$500). A deposit
//     is recoverable capital, NOT a cost: it is shown beside the verdict
//     and never subtracted from it.
//   - Expected share: the implied value x 5% community allocation, shared
//     by 20,000 farmers. That is an assumption about a launch that has not
//     happened; the page says so, and the ranking never depends on it.
//
//   net = expected share - gas cost; net/hour = net / plan hours.
//   Farm when net >= $25, Marginal when -$25 <= net < $25, Skip below that.

import type { Candidate } from "./model.ts";

export interface PlanCost {
  /** Gas cost of the 5 transactions, in dollars. */
  costUsd: number;
  /** Total time the plan takes, in hours. */
  hours: number;
  /** Capital at risk (deposit range), in dollars. */
  depositLowUsd: number;
  depositHighUsd: number;
  /** Expected airdrop share under the stated assumption, in dollars. */
  expectedShareUsd: number;
  /** Expected share minus gas cost, in dollars. */
  netUsd: number;
  /** Net per hour of the reader's time, in dollars. */
  netPerHourUsd: number;
  verdict: "Farm" | "Marginal" | "Skip";
}

export const COMMUNITY_SHARE = 0.05;
export const ASSUMED_FARMERS = 20000;

function gasPerTx(mainChain: string): number {
  if (/^ethereum$/i.test(mainChain)) return 6.0;
  if (/^solana$/i.test(mainChain)) return 0.1;
  return 1.5;
}

function depositRange(tvlUsd: number): [number, number] {
  if (tvlUsd >= 1e9) return [100, 250];
  if (tvlUsd >= 1e8) return [100, 300];
  if (tvlUsd >= 1e7) return [100, 500];
  return [50, 300];
}

export function planCost(c: Candidate): PlanCost {
  const mainChain = c.chains[0] ?? "its main chain";
  const txs = 5;
  const costUsd = Math.round(gasPerTx(mainChain) * txs * 100) / 100;
  const hours =
    Math.round((0.75 + txs * (10 / 60) + 0.75 + 0.25 * Math.max(0, c.chains.length - 1)) * 100) / 100;
  const [depositLowUsd, depositHighUsd] = depositRange(c.tvl_usd);
  const expectedShareUsd =
    Math.round(c.value.impliedValueUsd * COMMUNITY_SHARE / ASSUMED_FARMERS * 100) / 100;
  const netUsd = Math.round((expectedShareUsd - costUsd) * 100) / 100;
  const netPerHourUsd = Math.round((netUsd / hours) * 100) / 100;
  const verdict: PlanCost["verdict"] =
    netUsd >= 25 ? "Farm" : netUsd >= -25 ? "Marginal" : "Skip";
  return {
    costUsd,
    hours,
    depositLowUsd,
    depositHighUsd,
    expectedShareUsd,
    netUsd,
    netPerHourUsd,
    verdict,
  };
}

export function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2).replace(/\.00$/, "")}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export function fmtMoney(n: number): string {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return `${sign}$${abs.toFixed(2)}`;
}
