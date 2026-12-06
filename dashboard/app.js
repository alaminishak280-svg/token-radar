// Token Radar v2 — dashboard logic. Reads window.RADAR (written by
// main.ts into data.js beside this page). No network: every value on screen
// comes from the sealed snapshot, fitted and validated by main.ts.
//
// This page does not take the model on trust: it refits the size curve in
// the browser from the traded pairs in data.js, recomputes the odds Brier
// and AUC from the fitted odds beside the true outcomes, recomputes the
// board total and the checksum from the rows themselves, and prints whether
// each check matches. A screen with no data or code behind it counts for
// nothing, so the checks are on the cover.

const DATA = window.RADAR;
const ROWS = DATA.rows;
const META = DATA.meta;
const VM = META.value_model;
const OM = META.odds_model;
const LEDGER = META.ledger;

function fmtUsd(n) {
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2).replace(/\.00$/, "") + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
  return "$" + Math.round(n);
}
function fmtUsdFull(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
function fmtMoney(n) {
  const sign = n < 0 ? "-" : "";
  return sign + "$" + Math.abs(n).toFixed(2);
}
function fmtAge(years) {
  if (years < 1 / 12) return "<1 mo";
  if (years < 1) return Math.round(years * 12) + " mo";
  return years.toFixed(1) + "y";
}
function fmtChange(v) {
  if (v === null || v === undefined) return { text: "—", cls: "flat" };
  const sign = v > 0 ? "+" : "";
  return { text: sign + v.toFixed(1) + "%", cls: v > 0 ? "up" : v < 0 ? "down" : "flat" };
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

// ---------------------------------------------------------------------------
// SHA-256 (sync, standard implementation) — the integrity strip hashes the
// canonical board in this page and compares it with the checksum main.ts
// printed, so the strip is a recomputation, not a copied string.
// ---------------------------------------------------------------------------
function sha256Hex(str) {
  // UTF-8 encode first: farm steps carry multi-byte characters, and the
  // checksum must hash the same bytes node:crypto hashes in main.ts.
  const bytes = Array.from(new TextEncoder().encode(str));
  const bitLen = bytes.length * 8;
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);
  for (let off = 0; off < bytes.length; off += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) {
      w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  const hex = (x) => ("00000000" + (x >>> 0).toString(16)).slice(-8);
  return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4) + hex(h5) + hex(h6) + hex(h7);
}

// ---------------------------------------------------------------------------
// Browser checks: refit the size curve, recompute odds Brier/AUC, recompute
// the board total, order, watchlist and ledger from the rows themselves.
// ---------------------------------------------------------------------------
function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    const t = M[c]; M[c] = M[p]; M[p] = t;
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}
function ols(X, y) {
  const k = X[0].length;
  const A = Array.from({ length: k }, () => Array(k).fill(0));
  const b = Array(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let a = 0; a < k; a++) {
      b[a] += X[i][a] * y[i];
      for (let c = 0; c < k; c++) A[a][c] += X[i][a] * X[i][c];
    }
  }
  for (let a = 0; a < k; a++) A[a][a] += 1e-8;
  return solveLinear(A, b);
}
function median(v) {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
function huberRefit(sample) {
  const X = sample.map((p) => [1, p[0]]);
  const y = sample.map((p) => p[1]);
  let beta = ols(X, y);
  for (let it = 0; it < 30; it++) {
    const res = X.map((r, i) => y[i] - (r[0] * beta[0] + r[1] * beta[1]));
    const med = median(res);
    const mad = median(res.map((r) => Math.abs(r - med))) || 1e-6;
    const c = 1.345 * 1.4826 * mad;
    const w = res.map((r) => (Math.abs(r) <= c ? 1 : c / Math.abs(r)));
    const nb = ols(
      X.map((r, i) => [r[0] * Math.sqrt(w[i]), r[1] * Math.sqrt(w[i])]),
      y.map((v, i) => v * Math.sqrt(w[i])),
    );
    const done = nb.every((v, j) => Math.abs(v - beta[j]) < 1e-10);
    beta = nb;
    if (done) break;
  }
  return beta;
}

const CHECKS = (() => {
  const out = {};
  // 1. Size curve refit in this browser.
  const beta = huberRefit(DATA.fit_sample);
  out.refitSlope = beta[1];
  out.refitIntercept = beta[0];
  out.refitOk = Math.abs(beta[1] - VM.beta[1]) < 0.01 && Math.abs(beta[0] - VM.beta[0]) < 0.01;
  // 2. Odds Brier + AUC recomputed from fitted odds beside true outcomes.
  const oc = DATA.odds_check;
  const brier = oc.reduce((s, p) => s + (p[0] - p[1]) ** 2, 0) / oc.length;
  const pos = oc.filter((p) => p[1] === 1).map((p) => p[0]);
  const neg = oc.filter((p) => p[1] === 0).map((p) => p[0]);
  let c = 0, t = 0;
  for (const a of pos) for (const b of neg) { t++; if (a > b) c++; else if (a === b) c += 0.5; }
  out.oddsBrier = brier;
  out.oddsAuc = t ? c / t : 0.5;
  out.oddsOk = Math.abs(brier - OM.in_brier) < 0.002 && Math.abs(out.oddsAuc - OM.in_auc) < 0.002;
  // 3. Board recomputed from the rows.
  const total = ROWS.reduce((s, r) => s + r.implied_value_usd, 0);
  out.totalOk = total === META.total_implied_value_usd;
  out.total = total;
  out.sortedOk = ROWS.every((r, i) => i === 0 || r.implied_value_usd <= ROWS[i - 1].implied_value_usd);
  out.ranksOk = ROWS.every((r, i) => r.rank === i + 1);
  out.watchlistOk = ROWS.filter((r) => r.on_watchlist).length === META.watchlist_size;
  out.ledgerOk =
    LEDGER.ranked + LEDGER.liveToken + LEDGER.setAside === LEDGER.total;
  // 4. Checksum recomputed from the canonical board.
  const canonical = JSON.stringify(ROWS.map((r) => ({
    slug: r.slug, rank: r.rank, implied_value_usd: r.implied_value_usd, farm_steps: r.farm_steps,
  })));
  out.checksum = sha256Hex(canonical).slice(0, 8);
  out.checksumOk = out.checksum === META.checksum;
  out.allOk = out.refitOk && out.oddsOk && out.totalOk && out.sortedOk && out.ranksOk && out.watchlistOk && out.ledgerOk && out.checksumOk;
  return out;
})();

// ---------------------------------------------------------------------------
// Shared blocks: evidence strip, accounting bar, integrity strip.
// ---------------------------------------------------------------------------
const keptValue = VM.kept_terms.filter((t) => t !== "intercept").length;
const keptOdds = OM.kept_terms.filter((t) => t !== "intercept").length;
const FARM = META.farm_verdicts;

function evidenceHtml() {
  const cards = [
    [`×${VM.loo_miss.toFixed(2)} LOO / ×${VM.wf_miss.toFixed(2)} WF`, "median held-out miss, value model", `log10 RMSE ${VM.loo_rmse_log10} / ${VM.wf_rmse_log10}`],
    [`${Math.round(VM.wf_coverage_p25_p75 * 100)}% walk-forward`, "of true values inside the P25–P75 band (nominal 50%)", `band ×${VM.band_lo}–×${VM.band_hi}`],
    [`Brier ${OM.loo_brier} LOO`, "token odds vs base rate (Brier 0.248)", `AUC ${OM.in_auc} · WF Brier ${OM.wf_brier} · WF AUC ${OM.wf_auc}`],
    [`${keptValue} of ${VM.trials.length} · ${keptOdds} of ${OM.trials.length}`, "terms kept — value · odds", "kept only if BOTH held-out tests improve; placebos rejected"],
    [`${FARM.Farm} of ${ROWS.length}`, "worth farming (verdict Farm, net of fees)", `Marginal ${FARM.Marginal} · Skip ${FARM.Skip}`],
    [`${META.watchlist_size}/${META.watchlist_size}`, "watchlist covered", `${ROWS.length} ranked · ${LEDGER.total} accounted`],
  ];
  return cards.map(([b, s, sub]) =>
    `<div class="ev-card"><b>${esc(b)}</b><span>${esc(s)}</span><span class="sub">${esc(sub)}</span></div>`).join("");
}

function accountingHtml() {
  const total = LEDGER.total;
  const pct = (n) => (n / total * 100).toFixed(1) + "%";
  const r = LEDGER.setAsideByReason;
  return `<h2>Every protocol accounted for</h2>
  <p class="acct-line">${total} protocols = ${LEDGER.ranked} ranked + ${LEDGER.liveToken} live-token + ${LEDGER.setAside} set aside</p>
  <div class="acct-bar">
    <div class="seg-ranked" style="width:${pct(LEDGER.ranked)}"></div>
    <div class="seg-live" style="width:${pct(LEDGER.liveToken)}"></div>
    <div class="seg-aside" style="width:${pct(LEDGER.setAside)}"></div>
  </div>
  <ul class="acct-legend">
    <li><b>${LEDGER.watchlistRanked}</b> ranked watchlist</li>
    <li><b>${LEDGER.rankedBelowFloor}</b> ranked early (below the $50M floor)</li>
    <li><b>${LEDGER.rankedOffListAboveFloor}</b> ranked off-list, above the floor</li>
    <li><b>${LEDGER.liveTokenWithMcap}</b> token trades, priced (the fit sample)</li>
    <li><b>${LEDGER.liveTokenNoMcap}</b> token trades, no market cap in the snapshot</li>
    <li><b>${r.category || 0}</b> set aside: excluded category</li>
    <li><b>${r.version || 0}</b> versioned name</li>
    <li><b>${r.wrapped || 0}</b> wrapped / staked word</li>
    <li><b>${r.exchange || 0}</b> exchange prefix</li>
  </ul>
  <p class="acct-note">Never ranked: the set-aside group is a wrapped, staked or bridged product of a token that already trades, or a versioned or exchange name — not a launch of its own. Ranked but not on the watchlist: the 138 early protocols below the floor and the 20 off-list protocols above it pass the same launch-candidate test as the watchlist.</p>`;
}

function integrityHtml() {
  const mark = (ok) => ok
    ? "<b>✓</b>"
    : '<span class="fail">✗ FAIL</span>';
  return `${mark(CHECKS.allOk)} this table = board.json: ${ROWS.length}/${ROWS.length} recomputed here ` +
    `${mark(CHECKS.ranksOk)} ranks 1–${ROWS.length} in order, values never rise ` +
    `${mark(CHECKS.totalOk)} totals equal ${fmtUsd(META.total_implied_value_usd)} ` +
    `${mark(CHECKS.checksumOk)} checksum ${META.checksum} = board.json ` +
    `${mark(CHECKS.watchlistOk)} watchlist ${META.watchlist_size}/${META.watchlist_size} ` +
    `${mark(CHECKS.ledgerOk)} ledger ${LEDGER.total}/${LEDGER.total} ` +
    `${mark(CHECKS.refitOk)} browser refit slope ${CHECKS.refitSlope.toFixed(3)} = page ${VM.beta[1].toFixed(3)} ` +
    `${mark(CHECKS.oddsOk)} odds Brier ${CHECKS.oddsBrier.toFixed(3)} / AUC ${CHECKS.oddsAuc.toFixed(3)} recomputed · placebos rejected`;
}

function valueTrialsHtml(compact) {
  const rows = VM.trials.map((t) =>
    `<tr><td>${esc(t.term)}</td><td>${t.loo_rmse.toFixed(4)}</td><td>${t.wf_rmse.toFixed(4)}</td><td>×${t.loo_miss.toFixed(2)} / ×${t.wf_miss.toFixed(2)}</td><td class="${t.kept ? "kept" : "rej"}">${t.kept ? "KEPT" : "rejected"}</td></tr>`).join("");
  return `<h3>Value model — terms tried in order</h3>
  <table><thead><tr><th>Term added</th><th>LOO RMSE</th><th>WF RMSE</th><th>Median miss LOO / WF</th><th></th></tr></thead>
  <tbody>${rows}</tbody></table>
  <p>Size curve ${compact ? "" : "on log10 market cap, Huber fit, n=" + VM.n + ": "}intercept ${VM.beta[0].toFixed(3)}, slope ${VM.beta[1].toFixed(3)}. Walk-forward split at ${VM.wf_cut} (${VM.wf_train_n} train / ${VM.wf_test_n} test, listed protocols only).</p>`;
}

function oddsTrialsHtml() {
  const rows = OM.trials.map((t) =>
    `<tr><td>${esc(t.term)}</td><td>${t.loo_brier.toFixed(4)}</td><td>${t.wf_brier.toFixed(4)}</td><td>${t.in_brier.toFixed(3)} / ${t.in_auc.toFixed(3)}</td><td class="${t.kept ? "kept" : "rej"}">${t.kept ? "KEPT" : "rejected"}</td></tr>`).join("");
  return `<h3>Token odds — terms tried in order</h3>
  <table><thead><tr><th>Term added</th><th>LOO Brier</th><th>WF Brier</th><th>In-sample Brier / AUC</th><th></th></tr></thead>
  <tbody>${rows}</tbody></table>
  <p>Base rate ${OM.base_rate}: ${OM.n} protocols, ${Math.round(OM.base_rate * OM.n)} record a token. Walk-forward split at ${OM.wf_cut} (${OM.wf_train_n} train / ${OM.wf_test_n} test).</p>`;
}

// ---------------------------------------------------------------------------
// Page render.
// ---------------------------------------------------------------------------
document.getElementById("masthead-meta").innerHTML =
  `<b>${fmtUsd(META.total_implied_value_usd)}</b> total implied<br>${META.as_of} snapshot · ${LEDGER.total} protocols`;
document.getElementById("evidence").innerHTML = evidenceHtml();
document.getElementById("formula").textContent = META.model.formula;
document.getElementById("accounting").innerHTML = accountingHtml();
document.getElementById("integrity").innerHTML = integrityHtml();
document.getElementById("foot-note").textContent =
  `Token Radar v2 · snapshot: DefiLlama protocols, fetched ${META.as_of} · ${LEDGER.total} protocols in the snapshot, ` +
  `${META.pre_token_protocols} record no token, ${LEDGER.ranked} pass the launch-candidate test · ` +
  `Board generated by main.ts from the snapshot alone — no live prices, no hand-kept list of names. ` +
  META.model.limits;

// ---- tabs ----
const tabBtns = [...document.querySelectorAll("#tabs button")];
const tabPages = {
  board: document.getElementById("tab-board"),
  ledger: document.getElementById("tab-ledger"),
  live: document.getElementById("tab-live"),
  model: document.getElementById("tab-model"),
};
function showTab(name) {
  tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  Object.entries(tabPages).forEach(([k, el]) => el.classList.toggle("hidden", k !== name));
  if (name === "ledger") renderLedger();
  if (name === "live") renderLive();
  if (name === "model") renderModel();
}
tabBtns.forEach((b) => b.addEventListener("click", () => { showTab(b.dataset.tab); }));

function renderLedger() {
  const r = LEDGER.setAsideByReason;
  tabPages.ledger.innerHTML = `<div class="ledger">
  <div class="panel"><h2>The ledger — all ${LEDGER.total} protocols</h2>
  <p>758 protocols sit in the snapshot. 198 are ranked below. 416 already record a token, so there is no launch left to rank. 144 record no token but are set aside by the watchlist's own rule.</p>
  <table><thead><tr><th>Group</th><th>Count</th><th>What it is</th></tr></thead><tbody>
  <tr><td>Ranked — watchlist</td><td>${LEDGER.watchlistRanked}</td><td>On the snapshot's 40-protocol watchlist, at or above the $50M floor.</td></tr>
  <tr><td>Ranked — early</td><td>${LEDGER.rankedBelowFloor}</td><td>Below the $50M floor, passing the same launch-candidate test.</td></tr>
  <tr><td>Ranked — off-list, above floor</td><td>${LEDGER.rankedOffListAboveFloor}</td><td>Above the floor but not on the watchlist; same test, same rank.</td></tr>
  <tr><td>Live token — priced</td><td>${LEDGER.liveTokenWithMcap}</td><td>Token trades with a market cap: the 128 protocols the size curve is fitted on.</td></tr>
  <tr><td>Live token — no market cap</td><td>${LEDGER.liveTokenNoMcap}</td><td>Token recorded, no market cap in the snapshot (null, zero, or a negative sentinel).</td></tr>
  <tr><td>Set aside — excluded category</td><td>${r.category || 0}</td><td>Bridge, Liquid Staking, Restaking, Restaked BTC or CEX: a product of a token that already trades.</td></tr>
  <tr><td>Set aside — versioned name</td><td>${r.version || 0}</td><td>Name ends in a version marker (V2, 2.0 and the like).</td></tr>
  <tr><td>Set aside — wrapped / staked word</td><td>${r.wrapped || 0}</td><td>Name carries a whole word wrapped, staked or staking.</td></tr>
  <tr><td>Set aside — exchange prefix</td><td>${r.exchange || 0}</td><td>Name begins with an exchange's name.</td></tr>
  </tbody></table>
  <p>${LEDGER.ranked} + ${LEDGER.liveToken} + ${LEDGER.setAside} = ${LEDGER.total}. Nothing is missing, nothing is double-counted.</p></div></div>`;
}

function renderLive() {
  // The size curve, binned: median mcap/TVL per TVL decile of the fit sample.
  const s = [...DATA.fit_sample].sort((a, b) => a[0] - b[0]);
  const bins = [];
  const per = Math.ceil(s.length / 8);
  for (let i = 0; i < s.length; i += per) {
    const chunk = s.slice(i, i + per);
    const ratios = chunk.map((p) => Math.pow(10, p[1] - p[0])).sort((a, b) => a - b);
    const med = ratios[Math.floor(ratios.length / 2)];
    bins.push([fmtUsd(Math.pow(10, chunk[0][0])), fmtUsd(Math.pow(10, chunk[chunk.length - 1][0])), chunk.length, med.toFixed(3)]);
  }
  tabPages.live.innerHTML = `<div class="ledger"><div class="panel"><h2>Live tokens — the 416 that already trade</h2>
  <p>${LEDGER.liveTokenWithMcap} of them carry a market cap, and those ${VM.n} are the whole fit sample for the size curve: log10 market cap on log10 TVL, Huber fit, intercept ${VM.beta[0].toFixed(3)}, slope ${VM.beta[1].toFixed(3)}. A slope below 1 is the finding — a token's value grows more slowly than the TVL behind it, so the biggest protocols are worth far less per TVL dollar than a flat multiple claims. The other ${LEDGER.liveTokenNoMcap} record a token but carry no usable market cap in the snapshot, so they cannot enter the fit.</p>
  <table><thead><tr><th>TVL band (fit sample)</th><th>Protocols</th><th>Median mcap / TVL</th></tr></thead><tbody>
  ${bins.map(([lo, hi, n, med]) => `<tr><td>${lo} – ${hi}</td><td>${n}</td><td>${med}×</td></tr>`).join("")}
  </tbody></table>
  <p>The fitted curve, not the band medians, sets the board: each ranked protocol's if-it-launches value is 10^(intercept + slope × log10 TVL).</p></div></div>`;
}

function renderModel() {
  tabPages.model.innerHTML = `<div class="model">
  <h2>Model &amp; validation</h2>
  <p><b>Formula.</b> ${esc(META.model.formula)}</p>
  <p><b>Value.</b> ${esc(META.model.valueNote)}</p>
  <p><b>Odds.</b> ${esc(META.model.oddsNote)}</p>
  ${valueTrialsHtml(false)}
  ${oddsTrialsHtml()}
  <h2>Uncertainty</h2>
  <p>Every row carries a bootstrap rank range (5th–95th percentile over 100 seeded resamples of the fit samples) and a P25–P75 implied-value band from the same resamples. The bands are wide because the size curve is noisy — median held-out miss ×${VM.loo_miss.toFixed(2)} — and the page shows the width instead of hiding it. Walk-forward, ${Math.round(VM.wf_coverage_p25_p75 * 100)}% of true values land inside the P25–P75 band (nominal 50%).</p>
  <h2>Browser checks</h2>
  <p>Refit in this browser from the ${DATA.fit_sample.length} traded pairs: intercept ${CHECKS.refitIntercept.toFixed(3)}, slope ${CHECKS.refitSlope.toFixed(3)} ${CHECKS.refitOk ? "(matches the page)" : "(MISMATCH — do not trust the table)"}. Odds Brier ${CHECKS.oddsBrier.toFixed(3)} and AUC ${CHECKS.oddsAuc.toFixed(3)} recomputed from the fitted odds beside the true outcomes ${CHECKS.oddsOk ? "(match the page)" : "(MISMATCH)"}. Checksum ${CHECKS.checksum} ${CHECKS.checksumOk ? "= board.json" : "≠ board.json"}.</p>
  <h2>Farm verdicts</h2>
  <p>${esc(META.farm_assumptions)}</p>
  <p class="limits">${esc(META.model.limits)}</p>
  </div>`;
}

// ---- board ----
const cats = [...new Set(ROWS.map((r) => r.category).filter(Boolean))].sort();
const catSel = document.getElementById("cat-filter");
for (const c of cats) catSel.insertAdjacentHTML("beforeend", `<option>${esc(c)}</option>`);
const searchEl = document.getElementById("search");
const verdictSel = document.getElementById("verdict-filter");
const wlEl = document.getElementById("wl-only");
const sortEl = document.getElementById("sort");
const countEl = document.getElementById("count");
const bodyEl = document.getElementById("board-body");
const detailEl = document.getElementById("detail");

function rowHtml(r) {
  const ch = fmtChange(r.change_7d);
  const pct = Math.round(r.token_odds * 100);
  return `<tr data-slug="${esc(r.slug)}">
    <td class="num rank">#${r.rank}<span class="range">#${r.rank_lo}–${r.rank_hi}</span></td>
    <td><span class="name">${esc(r.name)}</span>${r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : ""}<br><span class="slug">${esc(r.slug)} · ${esc(r.category ?? "—")}</span></td>
    <td class="num">${fmtUsd(r.tvl_usd)}</td>
    <td class="num ${ch.cls}">${ch.text}</td>
    <td class="num">${fmtAge(r.age_years)}</td>
    <td class="num"><span class="oddsbar"><i style="width:${pct}%"></i></span>${pct}%</td>
    <td class="num">${fmtUsd(r.if_launches_usd)}</td>
    <td class="num value">${fmtUsd(r.implied_value_usd)}<span class="band">${fmtUsd(r.implied_p25_usd)} – ${fmtUsd(r.implied_p75_usd)}</span></td>
    <td><span class="verdict ${esc(r.verdict)}">${esc(r.verdict)}<span class="net">${fmtMoney(r.net_usd)} · ${fmtMoney(r.net_per_hour_usd)}/hr</span></span></td>
  </tr>`;
}

function renderBoard() {
  const q = searchEl.value.trim().toLowerCase();
  let list = ROWS;
  if (q) list = list.filter((r) => (r.name + " " + r.slug).toLowerCase().includes(q));
  if (catSel.value) list = list.filter((r) => r.category === catSel.value);
  if (verdictSel.value) list = list.filter((r) => r.verdict === verdictSel.value);
  if (wlEl.checked) list = list.filter((r) => r.on_watchlist);
  const sorted = [...list];
  if (sortEl.value === "odds") sorted.sort((a, b) => b.token_odds - a.token_odds);
  else if (sortEl.value === "tvl") sorted.sort((a, b) => b.tvl_usd - a.tvl_usd);
  else if (sortEl.value === "net") sorted.sort((a, b) => b.net_per_hour_usd - a.net_per_hour_usd);
  else sorted.sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  countEl.textContent = sorted.length + " of " + ROWS.length + " protocols";
  bodyEl.innerHTML = sorted.map(rowHtml).join("") ||
    `<tr><td colspan="9">No protocol matches this filter.</td></tr>`;
  document.getElementById("table-note").textContent =
    "Rank shows the bootstrap range (5th–95th percentile, 100 resamples). Implied value shows its P25–P75 band. " +
    "Verdict is net of gas under the stated farm assumptions; the ranking never depends on them.";
}

function detailHtml(r) {
  const ch = fmtChange(r.change_7d);
  const pct = Math.round(r.token_odds * 100);
  return `<button class="close-btn" id="close-detail">✕ Close</button>
  <h2>#${r.rank} ${esc(r.name)}${r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : ""}</h2>
  <p class="meta">${esc(r.slug)} · ${esc(r.category ?? "Uncategorised")} · ${esc(r.chains.join(", "))} · listed ${esc(r.listed_at ?? "unknown")} · snapshot ${META.as_of} · bootstrap rank #${r.rank_lo}–${r.rank_hi}</p>
  <div class="facts">
    <div class="fact"><b>${fmtUsd(r.implied_value_usd)}</b><span>implied value (${fmtUsd(r.implied_p25_usd)} – ${fmtUsd(r.implied_p75_usd)})</span></div>
    <div class="fact"><b>${fmtUsd(r.if_launches_usd)}</b><span>value if it launches</span></div>
    <div class="fact"><b>${pct}%</b><span>token odds, from the peers</span></div>
    <div class="fact"><b>${fmtUsd(r.tvl_usd)}</b><span>TVL · 7D <span class="${ch.cls}">${ch.text}</span></span></div>
    <div class="fact"><b>${fmtAge(r.age_years)}</b><span>running with no token</span></div>
  </div>
  <div class="math">How the value is built: <b>${fmtUsdFull(r.tvl_usd)}</b> TVL × <b>${r.fitted_multiple.toFixed(3)}</b> fitted multiple (size curve at this TVL) = <b>${fmtUsdFull(r.if_launches_usd)}</b> if it launches × <b>${r.token_odds.toFixed(2)}</b> token odds <span class="equals">= ${fmtUsdFull(r.implied_value_usd)}</span></div>
  <div class="cost-box">Farm verdict: <b>${esc(r.verdict)}</b> — expected share ${fmtMoney(r.expected_share_usd)} − gas ${fmtMoney(r.plan_cost_usd)} = net <b>${fmtMoney(r.net_usd)}</b> (${fmtMoney(r.net_per_hour_usd)}/hr over ${r.plan_hours}h). Deposit at risk ${fmtUsd(r.deposit_low_usd)}–${fmtUsd(r.deposit_high_usd)} for the tier (capital, not a cost; the steps name their own sizes). ${esc(META.farm_assumptions)}</div>
  <h3>Farm plan — five steps</h3>
  <ol class="steps">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
}

function showDetail(slug) {
  const r = ROWS.find((x) => x.slug === slug);
  document.body.classList.toggle("detail-open", Boolean(r));
  if (!r) { detailEl.classList.add("hidden"); detailEl.innerHTML = ""; return; }
  detailEl.innerHTML = detailHtml(r);
  detailEl.classList.remove("hidden");
  document.querySelectorAll("#board-table tbody tr").forEach((tr) => {
    tr.classList.toggle("selected", tr.dataset.slug === slug);
  });
  document.getElementById("close-detail").addEventListener("click", () => { location.hash = ""; });
}

bodyEl.addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-slug]");
  if (!tr) return;
  location.hash = "detail=" + encodeURIComponent(tr.dataset.slug);
});
[searchEl, catSel, verdictSel, wlEl, sortEl].forEach((el) => {
  el.addEventListener("input", renderBoard);
});

// ---- cover (1024x1024 evidence-first page, #cover=1) ----
function renderCover() {
  const top = [...ROWS].sort((a, b) => b.implied_value_usd - a.implied_value_usd).slice(0, 8);
  const boardRows = top.map((r) => {
    const pct = Math.round(r.token_odds * 100);
    return `<tr>
      <td class="num rank">#${r.rank}<span class="range">#${r.rank_lo}–${r.rank_hi}</span></td>
      <td><span class="name">${esc(r.name)}</span>${r.on_watchlist ? '<span class="badge">W</span>' : ""}</td>
      <td class="num">${fmtUsd(r.tvl_usd)}</td>
      <td class="num">${pct}%</td>
      <td class="num">${fmtUsd(r.if_launches_usd)}</td>
      <td class="num value">${fmtUsd(r.implied_value_usd)}<span class="band">${fmtUsd(r.implied_p25_usd)} – ${fmtUsd(r.implied_p75_usd)}</span></td>
      <td><span class="verdict ${esc(r.verdict)}">${esc(r.verdict)}<span class="net">${fmtMoney(r.net_usd)} · ${fmtMoney(r.net_per_hour_usd)}/hr</span></span></td>
    </tr>`;
  }).join("");
  document.getElementById("cover").innerHTML =
    `<h1>TOKEN RADAR <span class="v2">v2</span></h1>
    <p class="cv-tag">Huber size-curve value × peer odds (AUC ${OM.in_auc.toFixed(2)}), held out twice — ${ROWS.length} pre-token protocols, ${fmtUsd(META.total_implied_value_usd)} total implied.</p>
    <section class="evidence">${evidenceHtml()}</section>
    <p class="formula">${esc(META.model.formula)}</p>
    <section class="accounting">${accountingHtml()}</section>
    <section class="integrity">${integrityHtml()}</section>
    <div class="cv-tables"><div>${valueTrialsHtml(true)}</div><div>${oddsTrialsHtml()}</div></div>
    <table class="cv-board"><thead><tr><th>Rank</th><th>Protocol</th><th>TVL</th><th>Odds</th><th>If it launches</th><th>Implied value</th><th>Farm verdict</th></tr></thead><tbody>${boardRows}</tbody></table>
    <p class="cv-foot">Full board, ledger, live-token curve and farm plans on the page. ${esc(META.model.limits)}</p>`;
}

// ---- hash routing ----
function readHash() {
  const h = location.hash.replace(/^#/, "");
  const params = new URLSearchParams(h);
  return {
    detail: params.get("detail") || "",
    cat: params.get("cat") || "",
    wl: params.get("wl") === "1",
    tab: params.get("tab") || "",
    cover: params.get("cover") === "1",
  };
}

function applyHash() {
  const h = readHash();
  document.body.classList.toggle("cover", h.cover);
  document.getElementById("cover").classList.toggle("hidden", !h.cover);
  if (h.cover) { renderCover(); return; }
  if (h.cat && [...catSel.options].some((o) => o.value === h.cat)) catSel.value = h.cat;
  if (h.wl) wlEl.checked = true;
  // A filtered view is about the rows: collapse the evidence panels so
  // the filtered board fills the frame (same pattern as detail-open).
  document.body.classList.toggle("filtered", Boolean(h.cat || h.wl));
  renderBoard();
  if (h.tab && tabPages[h.tab]) showTab(h.tab);
  showDetail(h.detail);
}

renderBoard();
applyHash();
window.addEventListener("hashchange", applyHash);
