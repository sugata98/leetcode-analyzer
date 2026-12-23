// Content script: adds an "Analyze Code" button to LeetCode submission pages, collects the
// problem and code, asks the background worker to call Gemini, then renders the result.

(function () {
  const BTN_ID = "lca-analyze-btn";
  const PANEL_ID = "lca-analysis-panel";
  const { extractBigO, parse, compareGrowth, chartSvg } = globalThis.LCAComplexity;
  let shownSubmissionId = "";

  // ------------------------------------------------------------------
  // DOM helpers
  // ------------------------------------------------------------------
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const textOf = (el) => ((el && (el.innerText || el.textContent)) || "").trim();

  // /problems/two-sum/submissions/123456/ -> { slug: "two-sum", submissionId: "123456" }
  function getPageInfo() {
    const m = location.pathname.match(/^\/problems\/([^/]+)(?:\/submissions\/(\d+))?/);
    return { slug: m?.[1] || "", submissionId: m?.[2] || "" };
  }

  // ------------------------------------------------------------------
  // Collect the submission: LeetCode's own API first, the page as a fallback
  // ------------------------------------------------------------------
  const STATUS = {
    10: "Accepted",
    11: "Wrong Answer",
    12: "Memory Limit Exceeded",
    13: "Output Limit Exceeded",
    14: "Time Limit Exceeded",
    15: "Runtime Error",
    20: "Compile Error",
  };

  async function fetchFromApi({ slug, submissionId }) {
    const csrf = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] || "";
    const res = await fetch("/graphql/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrftoken": csrf },
      body: JSON.stringify({
        query: `query lcaSubmission($submissionId: Int!, $titleSlug: String!) {
          submissionDetails(submissionId: $submissionId) {
            code runtimeDisplay memoryDisplay statusCode totalCorrect totalTestcases
            lang { verboseName }
          }
          question(titleSlug: $titleSlug) { title content }
        }`,
        variables: { submissionId: Number(submissionId), titleSlug: slug },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`LeetCode API ${res.status}`);
    const { data } = await res.json();
    const sub = data?.submissionDetails;
    if (!sub?.code) throw new Error("LeetCode API returned no code");

    const html = data.question?.content || "";
    const description = new DOMParser().parseFromString(html, "text/html").body.textContent;
    const tests =
      sub.totalTestcases != null ? ` (${sub.totalCorrect ?? 0}/${sub.totalTestcases} tests)` : "";
    return {
      submissionId,
      problem: { title: data.question?.title || slug, description: description.slice(0, 6000) },
      code: sub.code,
      language: sub.lang?.verboseName || "",
      stats: {
        runtime: sub.runtimeDisplay || "",
        memory: sub.memoryDisplay || "",
        status: (STATUS[sub.statusCode] || "") + tests,
      },
      passed: sub.statusCode === 10,
    };
  }

  function scrapeFromPage({ slug, submissionId }) {
    // Submitted code is in a highlighted block. Take the longest one, and use the editor
    // only as a last resort because it renders just the visible lines.
    let code = "";
    for (const el of qsa('div.submission-code, code[class*="language-"], pre code')) {
      const txt = textOf(el);
      if (txt.length > code.length) code = txt;
    }
    if (!code) code = qsa(".view-line").map(textOf).join("\n");

    const verdict = textOf(findSubmissionResultRoot());
    const status = Object.values(STATUS).find((name) => verdict.startsWith(name)) || "";
    const body = document.body.innerText;
    return {
      submissionId,
      problem: {
        title: slug.replace(/-/g, " "),
        description: textOf(qs('div[data-track-load="description_content"]')).slice(0, 6000),
      },
      code,
      language: textOf(qs('[data-cy="lang-select"]') || qs('button[class*="language"]')),
      stats: {
        runtime: body.match(/Runtime\s*:?\s*([\d.]+\s*ms)/i)?.[1] || "",
        memory: body.match(/Memory\s*:?\s*([\d.]+\s*MB)/i)?.[1] || "",
        status,
      },
      passed: status ? status === "Accepted" : null, // null: let the model decide
    };
  }

  async function collectSubmission(page) {
    try {
      return await fetchFromApi(page);
    } catch {
      return scrapeFromPage(page);
    }
  }

  // ------------------------------------------------------------------
  // Find where the button goes
  // ------------------------------------------------------------------
  // Strategy: find the action-button row that holds LC's own "Analysis" +
  // "Solution" buttons at the top of the submission detail panel. The
  // tightest common ancestor of those two buttons is that flex row.
  function findActionButton(label) {
    const buttons = qsa("button, a");
    const target = label.toLowerCase();
    for (const b of buttons) {
      const t = textOf(b).toLowerCase();
      if (t === target) return b;
    }
    return null;
  }

  function commonAncestor(a, b) {
    if (!a || !b) return null;
    const ancestors = new Set();
    let p = a;
    while (p) {
      ancestors.add(p);
      p = p.parentElement;
    }
    p = b;
    while (p) {
      if (ancestors.has(p)) return p;
      p = p.parentElement;
    }
    return null;
  }

  function findHeaderAnchor() {
    // Prefer: the tightest flex row containing BOTH Analysis and Solution buttons.
    const analysisBtn = findActionButton("analysis");
    const solutionBtn =
      findActionButton("solution") || findActionButton("solutions");
    if (analysisBtn && solutionBtn) {
      const row = commonAncestor(analysisBtn, solutionBtn);
      if (row) return row;
    }
    // Secondary: just the Solution button's flex parent (the immediate row).
    if (solutionBtn && solutionBtn.parentElement) {
      return solutionBtn.parentElement;
    }
    // Tertiary: just the Analysis button's flex parent.
    if (analysisBtn && analysisBtn.parentElement) {
      return analysisBtn.parentElement;
    }
    return null;
  }

  function findSubmissionResultRoot() {
    // The verdict heading. Bare "Accepted" labels also appear in problem stats, so a
    // short element that starts with a verdict only counts if a test count is with it.
    const verdict = new RegExp(`^(${Object.values(STATUS).join("|")})\\b`);
    let testsEl = null;
    for (const el of qsa("span, div, h3, h4, p")) {
      const t = (el.textContent || "").trim();
      if (!t || t.length > 200) continue;
      if (/testcases?\s+passed/i.test(t)) {
        if (verdict.test(t)) return el;
        testsEl = testsEl || el;
      } else if (!testsEl && el.matches("h3, h4") && verdict.test(t)) {
        return el;
      }
    }
    return testsEl;
  }

  // ------------------------------------------------------------------
  // Render UI
  // ------------------------------------------------------------------
  // Strip Tailwind-style utility classes that would make a wrapping row stretch
  // its flex children (our button + Solution button) to the tallest element,
  // or clip overflow and force a horizontal scrollbar. We walk up several
  // levels because LC wraps buttons in multiple nested divs (Radix tooltips,
  // flex wrappers, etc.).
  function normalizeFlexParent(parent) {
    if (!parent) return;
    const bad = [
      "flex-none",
      "flex-shrink-0",
      "self-stretch",
      "items-stretch",
      "h-full",
      "overflow-hidden",
      "whitespace-nowrap",
    ];
    let node = parent;
    for (let i = 0; i < 5 && node && node !== document.body; i++) {
      if (!node.dataset || !node.dataset.lcaNormalized) {
        for (const c of bad) node.classList && node.classList.remove(c);
        if (node.style) {
          node.style.alignItems = "center";
          node.style.flexWrap = "wrap";
          node.style.flexShrink = "1";
          node.style.minWidth = "0";
          node.style.overflow = "visible";
        }
        if (node.dataset) node.dataset.lcaNormalized = "1";
      }
      node = node.parentElement;
    }
  }

  // Normalize a button that might have been stretched by a parent flex container.
  function normalizeActionButton(btn) {
    if (!btn || btn.dataset.lcaNormalized) return;
    ["self-stretch", "h-full", "flex-1", "flex-grow"].forEach((c) =>
      btn.classList.remove(c)
    );
    btn.style.alignSelf = "center";
    btn.style.height = "auto";
    btn.dataset.lcaNormalized = "1";
  }

  // A zero-height flex "break" element that, inside a flex-wrap row, forces
  // subsequent siblings onto the next line. Used to push LC's Solution button
  // below our Analyze Code button.
  function makeFlexBreak() {
    const br = document.createElement("div");
    br.className = "lca-flex-break";
    br.style.flexBasis = "100%";
    br.style.width = "100%";
    br.style.height = "0";
    return br;
  }

  function ensureButton(root) {
    if (document.getElementById(BTN_ID)) return;

    const btn = document.createElement("button");
    btn.id = BTN_ID;
    btn.className = "lca-btn";
    btn.textContent = "⚡ Analyze Code";
    btn.type = "button";
    btn.addEventListener("click", () => runAnalysis(false));

    const analysisBtn = findActionButton("analysis");
    const solutionBtn =
      findActionButton("solution") || findActionButton("solutions");

    // Preferred: inject right before LC's Analysis button, then a flex-break
    // so the Solution button drops to the next line below ours.
    if (analysisBtn && analysisBtn.parentElement) {
      normalizeFlexParent(analysisBtn.parentElement);
      normalizeActionButton(analysisBtn);
      if (solutionBtn) normalizeActionButton(solutionBtn);
      const parent = analysisBtn.parentElement;
      parent.insertBefore(btn, analysisBtn);
      parent.insertBefore(makeFlexBreak(), analysisBtn);
      return;
    }

    // Secondary: inject right before the Solution button + break after.
    if (solutionBtn && solutionBtn.parentElement) {
      normalizeFlexParent(solutionBtn.parentElement);
      normalizeActionButton(solutionBtn);
      const parent = solutionBtn.parentElement;
      parent.insertBefore(btn, solutionBtn);
      parent.insertBefore(makeFlexBreak(), solutionBtn);
      return;
    }

    // Tertiary: header row anchor.
    const headerRow = findHeaderAnchor();
    if (headerRow) {
      normalizeFlexParent(headerRow);
      headerRow.appendChild(btn);
      return;
    }

    // Fallback: insert right after the result root.
    if (root && root.parentElement) {
      root.parentElement.insertBefore(btn, root.nextSibling);
    }
  }

  function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = PANEL_ID;
      panel.className = "lca-panel";

      const btn = document.getElementById(BTN_ID);
      // Walk up out of the action-button flex row so the panel starts on a
      // new line, flush with the left edge — not inside the row where it
      // would stretch sibling buttons (like Solution) vertically.
      let insertAfter = btn;
      if (btn) {
        let p = btn.parentElement;
        for (let i = 0; i < 3 && p; i++) {
          const cs = getComputedStyle(p);
          if (cs.display.includes("flex") && cs.flexDirection.startsWith("row")) {
            insertAfter = p;
            p = p.parentElement;
          } else {
            break;
          }
        }
      }

      if (insertAfter && insertAfter.parentElement) {
        insertAfter.parentElement.insertBefore(panel, insertAfter.nextSibling);
      } else {
        document.body.appendChild(panel);
      }
    }
    return panel;
  }

  function renderLoading() {
    ensurePanel().innerHTML = `
      <div class="lca-card lca-loading" role="status">
        <div class="lca-spinner"></div>
        <div>Analyzing your submission with Gemini…</div>
      </div>
    `;
  }

  // Errors the user can fix in settings get a button that goes there.
  const SETTINGS_ERRORS = new Set(["NO_KEY", "BAD_KEY", "MODEL", "QUOTA", "TIMEOUT"]);

  function renderError({ message, code }) {
    const panel = ensurePanel();
    const isSetup = code === "NO_KEY";
    panel.innerHTML = `
      <div class="lca-card ${isSetup ? "" : "lca-error"}" role="alert">
        <div class="lca-card-title">${isSetup ? "One step left" : "Analysis failed"}</div>
        <div>${escapeHtml(message)}</div>
        ${
          SETTINGS_ERRORS.has(code)
            ? '<button type="button" class="lca-btn lca-open-settings">Open settings</button>'
            : ""
        }
      </div>
    `;
    qs(".lca-open-settings", panel)?.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_SETTINGS" });
    });
  }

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

  function renderResult({ result, model }, passed) {
    const panel = ensurePanel();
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
      ["Code Style", [c.readability, c.structure].every((r) => /^(good|excellent)$/i.test(r || ""))],
    ];

    panel.innerHTML = `
      <div class="lca-card lca-summary ${didPass ? "" : "lca-fail"}">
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
      </div>

      <div class="lca-card">
        <div class="lca-card-title">👣 Approach</div>
        ${row("Yours", a.current)}
        ${row("Suggested", a.suggested)}
        ${row("Key idea", a.keyIdea)}
      </div>

      <div class="lca-card">
        <div class="lca-card-title">⚡ Efficiency</div>
        <div class="lca-metrics">
          ${renderMetric("Time", e.currentTime, e.suggestedTime)}
          ${renderMetric("Space", e.currentSpace, e.suggestedSpace)}
        </div>
        <div>${escapeHtml(e.suggestions || "")}</div>
      </div>

      <div class="lca-card">
        <div class="lca-card-title">🎨 Code Style</div>
        ${row("Readability", c.readability)}
        ${row("Structure", c.structure)}
        ${row("Suggestions", c.suggestions)}
      </div>

      <div class="lca-footer">
        <span>${escapeHtml(model)} · AI can be wrong · Not affiliated with LeetCode</span>
        <button type="button" class="lca-link">Re-analyze</button>
      </div>
    `;
    qs(".lca-link", panel).addEventListener("click", () => runAnalysis(true));
  }

  // ------------------------------------------------------------------
  // Main action
  // ------------------------------------------------------------------
  async function runAnalysis(force) {
    const btn = document.getElementById(BTN_ID);
    const page = getPageInfo();
    // Drop the answer if the user has moved to another submission meanwhile.
    const isStale = () => getPageInfo().submissionId !== page.submissionId;
    if (btn) btn.disabled = true;
    renderLoading();

    try {
      if (!chrome.runtime?.id) {
        throw new Error("The extension was updated. Refresh this page, then try again.");
      }
      const { passed, ...payload } = await collectSubmission(page);
      if (!payload.code) {
        throw new Error("Couldn't find your submitted code on this page. Refresh and try again.");
      }
      const resp = await chrome.runtime.sendMessage({ type: "ANALYZE_SUBMISSION", payload, force });
      if (isStale()) return;
      if (resp?.ok) renderResult(resp, passed);
      else renderError({ message: resp?.error || "No response from the extension.", code: resp?.code });
    } catch (err) {
      if (!isStale()) renderError({ message: err.message || String(err) });
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ------------------------------------------------------------------
  // LeetCode is a single-page app: watch it and keep the button in place
  // ------------------------------------------------------------------
  function removeUi() {
    qsa(`#${BTN_ID}, #${PANEL_ID}, .lca-flex-break`).forEach((el) => el.remove());
  }

  function tick() {
    const { submissionId } = getPageInfo();
    if (submissionId !== shownSubmissionId) {
      shownSubmissionId = submissionId;
      removeUi(); // never show one submission's analysis on another
    }
    if (!submissionId || document.getElementById(BTN_ID)) return;
    qsa(".lca-flex-break").forEach((el) => el.remove());
    ensureButton(findHeaderAnchor() ? null : findSubmissionResultRoot());
  }

  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      try {
        tick();
      } catch (e) {
        console.debug("[Complexity Analyzer for LeetCode]", e); // never break the page
      }
    }, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });

  tick();
})();
