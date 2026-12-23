// Turns an analysis into HTML. Shared by LeetCode pages and the sample page.
// Loaded after complexity.js.

(function () {
  const { extractBigO, parse, compareGrowth, chartSvg } = globalThis.LCAComplexity;

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const same = (a, b) =>
    String(a || "").replace(/\s+/g, "").toLowerCase() ===
    String(b || "").replace(/\s+/g, "").toLowerCase();

  // "O(N^2 * log N)" -> O(N² · log N) as HTML
  function formatBigO(text) {
    return escapeHtml(extractBigO(text) || text || "—")
      .replace(/\^\(([^()]*)\)|\^([\w.]+)/g, (_, group, plain) => `<sup>${group ?? plain}</sup>`)
      .replace(/\s*\*\s*/g, " · ")
      .replace(/sqrt\(([^()]*)\)/gi, "√($1)")
      .replace(/log|min|max/g, '<span class="lca-fn">$&</span>');
  }

  // Compare growth rates where both can be read, so O(n) and O(M + N) count as equal.
  function isOptimal(current, suggested) {
    const cur = parse(current);
    const sug = parse(suggested);
    return cur && sug ? compareGrowth(cur, sug) <= 0 : same(current, suggested);
  }

  function renderMetric(name, current, suggested) {
    const optimal = isOptimal(current, suggested);
    const cur = parse(current);
    const sug = parse(suggested);
    // The faster suggestion may cost more space than yours; show that trade-off too.
    const tradeOff = Boolean(cur && sug && compareGrowth(cur, sug) < 0);
    const showSuggested = !optimal || tradeOff;
    // If either can't be read, show the text alone rather than half a comparison.
    const chart = cur && (!showSuggested || sug) ? chartSvg(cur, showSuggested ? sug : null) : "";
    const badge = optimal ? (tradeOff ? "✓ Yours is lower" : "✓ Optimal") : "Can improve";
    const key = (cls) => (chart ? `<i class="lca-key ${cls}"></i>` : "");
    return `
      <figure class="lca-metric">
        <figcaption>
          <span class="lca-metric-head">
            <span class="lca-label">${name}</span>
            <span class="lca-badge ${optimal ? "lca-ok" : "lca-improve"}">${badge}</span>
          </span>
          <span class="lca-bigo">${formatBigO(current)}</span>
        </figcaption>
        ${chart}
        <div class="lca-legend">
          ${chart ? `<span>${key("")}Yours</span>` : ""}
          ${
            showSuggested
              ? `<span>${key("lca-key-suggested")}Suggested <b>${formatBigO(suggested)}</b></span>`
              : ""
          }
        </div>
      </figure>
    `;
  }

  function row(label, value) {
    return `<div class="lca-row"><span class="lca-label">${label}</span><span>${escapeHtml(
      value || "—"
    )}</span></div>`;
  }

  // `footer` is trusted HTML. `passed` is LeetCode's verdict, or null if unknown.
  function resultHtml(result, { passed = null, footer = "" } = {}) {
    const v = result.verdict || {};
    const a = result.approach || {};
    const e = result.efficiency || {};
    const c = result.codeStyle || {};

    const didPass = passed ?? Boolean(v.passed); // LeetCode's verdict beats the model's
    const checks = [
      ["Approach", a.isOptimal ?? same(a.current, a.suggested)],
      [
        "Efficiency",
        isOptimal(e.currentTime, e.suggestedTime) && isOptimal(e.currentSpace, e.suggestedSpace),
      ],
      ["Code style", [c.readability, c.structure].every((r) => /^(good|excellent)$/i.test(r || ""))],
    ];

    return `
      <div class="lca-card">
        <section class="${didPass ? "" : "lca-fail"}">
          <div class="lca-checks">
            ${checks
              .map(
                ([name, ok]) =>
                  `<span class="${ok ? "lca-ok" : "lca-improve"}">${ok ? "✓" : "△"} ${name}</span>`
              )
              .join("")}
          </div>
          <div><b class="lca-verdict">${didPass ? "Accepted." : "Not accepted yet."}</b> ${escapeHtml(
            v.summary || ""
          )}</div>
        </section>

        <section>
          <h3 class="lca-title">Approach</h3>
          ${row("Yours", a.current)}
          ${row("Suggested", a.suggested)}
          ${row("Key idea", a.keyIdea)}
        </section>

        <section>
          <h3 class="lca-title">Efficiency</h3>
          <div class="lca-metrics">
            ${renderMetric("Time", e.currentTime, e.suggestedTime)}
            ${renderMetric("Space", e.currentSpace, e.suggestedSpace)}
          </div>
          <div>${escapeHtml(e.suggestions || "")}</div>
        </section>

        <section>
          <h3 class="lca-title">Code style</h3>
          ${row("Readability", c.readability)}
          ${row("Structure", c.structure)}
          ${row("Suggestions", c.suggestions)}
        </section>

        <div class="lca-footer">${footer}</div>
      </div>
    `;
  }

  globalThis.LCARender = { escapeHtml, resultHtml };
})();
