// Token Radar — dashboard logic. Reads window.RADAR (written by main.ts
// into data.js beside this page). No network: every value on screen comes
// from the sealed snapshot, ranked by main.ts's model.

const DATA = window.RADAR;
const ROWS = DATA.rows;
const META = DATA.meta;

function fmtUsd(n) {
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2).replace(/\.00$/, "") + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
  return "$" + Math.round(n);
}

function fmtUsdFull(n) {
  return "$" + n.toLocaleString("en-US");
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

// ---- header stats ----
const totalImplied = ROWS.reduce((s, r) => s + r.implied_value_usd, 0);
document.getElementById("stats").innerHTML = [
  [ROWS.length, "pre-token protocols ranked"],
  [META.watchlist_size, "on the DefiLlama watchlist"],
  [fmtUsd(totalImplied), "total implied launch value"],
  [META.pre_token_protocols, "record no token in the snapshot"],
  [META.protocols_in_snapshot - META.pre_token_protocols, "already trade a token"],
  [META.as_of, "snapshot date (DefiLlama)"],
].map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");

// ---- methodology panel (the model, in the judge's view) ----
document.getElementById("formula").textContent = META.model.formula;
document.getElementById("multiple-note").textContent = META.model.multipleNote;
document.getElementById("limits").textContent = META.model.limits;
document.getElementById("multiples").innerHTML =
  "<tr><th>Category</th><th>Launch multiple</th><th>Launched protocols in snapshot</th></tr>" +
  META.model.multiplesUsed
    .map((m) => `<tr><td>${esc(m.category)}</td><td>${m.multiple.toFixed(3)}×</td><td>${m.launched}</td></tr>`)
    .join("");

// ---- filter controls ----
const cats = [...new Set(ROWS.map((r) => r.category).filter(Boolean))].sort();
const chains = [...new Set(ROWS.flatMap((r) => r.chains))].sort();
const catSel = document.getElementById("cat");
const chainSel = document.getElementById("chain");
for (const c of cats) catSel.insertAdjacentHTML("beforeend", `<option>${esc(c)}</option>`);
for (const c of chains) chainSel.insertAdjacentHTML("beforeend", `<option>${esc(c)}</option>`);

const qEl = document.getElementById("q");
const sortEl = document.getElementById("sort");
const wlEl = document.getElementById("watchlist-only");
const countEl = document.getElementById("count");
const rowsEl = document.getElementById("rows");
const emptyEl = document.getElementById("empty");
const detailEl = document.getElementById("detail");

function currentFilters() {
  return {
    q: qEl.value.trim().toLowerCase(),
    cat: catSel.value,
    chain: chainSel.value,
    wl: wlEl.checked,
    sort: sortEl.value,
  };
}

function applyFilters(list, f) {
  let out = list;
  if (f.q) out = out.filter((r) => (r.name + " " + r.slug).toLowerCase().includes(f.q));
  if (f.cat) out = out.filter((r) => r.category === f.cat);
  if (f.chain) out = out.filter((r) => r.chains.includes(f.chain));
  if (f.wl) out = out.filter((r) => r.on_watchlist);
  const sorted = [...out];
  if (f.sort === "tvl") sorted.sort((a, b) => b.tvl_usd - a.tvl_usd);
  else if (f.sort === "growth") sorted.sort((a, b) => (b.change_7d ?? -999) - (a.change_7d ?? -999));
  else if (f.sort === "age") sorted.sort((a, b) => b.age_years - a.age_years);
  else sorted.sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  return sorted;
}

function rowHtml(r) {
  const ch = fmtChange(r.change_7d);
  return `<tr data-slug="${esc(r.slug)}">
    <td class="num rank">${r.rank}</td>
    <td><span class="name">${esc(r.name)}</span>${r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : ""}<br><span class="slug">${esc(r.slug)}</span></td>
    <td>${esc(r.category ?? "—")}</td>
    <td class="chains">${esc(r.chains.slice(0, 3).join(", "))}${r.chains.length > 3 ? " +" + (r.chains.length - 3) : ""}</td>
    <td class="num">${fmtUsd(r.tvl_usd)}</td>
    <td class="num ${ch.cls}">${ch.text}</td>
    <td class="num">${fmtAge(r.age_years)}</td>
    <td class="num value">${fmtUsd(r.implied_value_usd)}</td>
    <td><button class="plan-btn" data-plan="${esc(r.slug)}">Farm plan →</button></td>
  </tr>`;
}

function render() {
  const f = currentFilters();
  const list = applyFilters(ROWS, f);
  countEl.textContent = list.length + " of " + ROWS.length + " protocols";
  rowsEl.innerHTML = list.map(rowHtml).join("");
  emptyEl.hidden = list.length > 0;
  // Keep the open detail's row highlighted after a filter re-render.
  const open = readHash().detail;
  if (open) {
    document.querySelectorAll("#board tbody tr").forEach((tr) => {
      tr.classList.toggle("selected", tr.dataset.slug === open);
    });
  }
}

function detailHtml(r) {
  const ch = fmtChange(r.change_7d);
  return `<button class="close-btn" id="close-detail">✕ Close</button>
  <h2>#${r.rank} ${esc(r.name)}${r.on_watchlist ? '<span class="badge">WATCHLIST</span>' : ""}</h2>
  <p class="meta">${esc(r.slug)} · ${esc(r.category ?? "Uncategorised")} · ${esc(r.chains.join(", "))} · listed ${esc(r.listed_at ?? "unknown")} · snapshot 14 Nov 2026</p>
  <div class="facts">
    <div class="fact"><b>${fmtUsd(r.implied_value_usd)}</b><span>implied launch value</span></div>
    <div class="fact"><b>${fmtUsd(r.tvl_usd)}</b><span>TVL in the snapshot</span></div>
    <div class="fact"><b class="${ch.cls}">${ch.text}</b><span>TVL change, 7 days</span></div>
    <div class="fact"><b>${fmtAge(r.age_years)}</b><span>running with no token</span></div>
    <div class="fact"><b>${r.multiple.toFixed(3)}×</b><span>launch multiple (${esc(r.category ?? "global")})</span></div>
  </div>
  <div class="math">How the value is built: <b>${fmtUsdFull(r.tvl_usd)}</b> TVL × <b>${r.multiple.toFixed(3)}</b> multiple × <b>${r.growth_factor.toFixed(3)}</b> growth × <b>${r.age_factor.toFixed(3)}</b> age × <b>${r.chain_factor.toFixed(3)}</b> chains <span class="equals">= ${fmtUsdFull(r.implied_value_usd)}</span></div>
  <h3>Farm plan — five steps</h3>
  <ol class="steps">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
}

function showDetail(slug) {
  const r = ROWS.find((x) => x.slug === slug);
  document.body.classList.toggle("detail-open", Boolean(r));
  if (!r) { detailEl.hidden = true; detailEl.innerHTML = ""; return; }
  detailEl.innerHTML = detailHtml(r);
  detailEl.hidden = false;
  document.querySelectorAll("#board tbody tr").forEach((tr) => {
    tr.classList.toggle("selected", tr.dataset.slug === slug);
  });
  document.getElementById("close-detail").addEventListener("click", () => {
    location.hash = "";
  });
}

// ---- hash routing: #detail=<slug> and #cat=<category>&chain=<chain>&wl=1 ----
// #cover=1 shrinks the methodology panel to heading + formula so the board
// fills the frame (cover screenshot mode; the full panel stays on the page).
function readHash() {
  const h = location.hash.replace(/^#/, "");
  const params = new URLSearchParams(h);
  return {
    detail: params.get("detail") || "",
    cat: params.get("cat") || "",
    chain: params.get("chain") || "",
    wl: params.get("wl") === "1",
    sort: params.get("sort") || "",
    cover: params.get("cover") === "1",
  };
}

function applyHash() {
  const h = readHash();
  document.body.classList.toggle("cover", h.cover);
  if (h.cat && [...catSel.options].some((o) => o.value === h.cat)) catSel.value = h.cat;
  if (h.chain && [...chainSel.options].some((o) => o.value === h.chain)) chainSel.value = h.chain;
  if (h.wl) wlEl.checked = true;
  if (h.sort && [...sortEl.options].some((o) => o.value === h.sort)) sortEl.value = h.sort;
  render();
  showDetail(h.detail);
}

rowsEl.addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-slug]");
  if (!tr) return;
  location.hash = "detail=" + encodeURIComponent(tr.dataset.slug);
});
[qEl, catSel, chainSel, sortEl, wlEl].forEach((el) => {
  el.addEventListener("input", () => { render(); });
});

applyHash();
window.addEventListener("hashchange", applyHash);
