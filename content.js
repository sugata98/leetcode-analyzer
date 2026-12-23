// Content script: adds an "Analyze Code" button to LeetCode submission pages, collects the
// problem and code, asks the background worker to call Gemini, then renders the result.

(function () {
  const BTN_ID = "lca-analyze-btn";
  const PANEL_ID = "lca-analysis-panel";
  const { escapeHtml, resultHtml } = globalThis.LCARender;
  const SAMPLE = globalThis.LCASample;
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

    const verdict = textOf(findHeader());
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
  // Find LeetCode's result header and add to it
  //
  //   column                      <- our panel goes in here, right after the header
  //     header (space-between)
  //       verdict, test count, user, date
  //       actions                 <- our button goes first in here
  //         Analysis, Solution
  //     LeetCode's own cards
  //
  // Only add elements. Never restyle LeetCode's: that shifts the rest of the page.
  // ------------------------------------------------------------------
  const isVisible = (el) => el.getClientRects().length > 0;

  function findHeader() {
    const names = new Set(Object.values(STATUS));
    for (const el of qsa("span, div, h3, h4, p")) {
      const t = (el.textContent || "").trim();
      // Compile errors have no test count, so look for the verdict too.
      if (t.length > 60 || !(names.has(t) || /testcases?\s+passed/i.test(t))) continue;
      if (!isVisible(el)) continue;

      let row = el;
      for (let i = 0; i < 6 && row; i++, row = row.parentElement) {
        const cs = getComputedStyle(row);
        if (cs.display === "flex" && cs.justifyContent === "space-between") break;
      }
      // The tab label and problem stats also say "Accepted". Only the header has the date.
      if (row && row.textContent.length < 400 && /submitted at/i.test(row.textContent)) return row;
    }
    return null;
  }

  function findActions(header) {
    const known = qsa("button, a", header).find((b) => /^(analysis|solutions?)$/i.test(textOf(b)));
    let el = known;
    while (el && el.parentElement !== header) el = el.parentElement;
    return el && el !== known ? el : header;
  }

  // When there's little room, show only the icon so LeetCode's text stays readable.
  const COMPACT_BELOW = 560;
  const headerSize = new ResizeObserver(([entry]) => {
    document
      .getElementById(BTN_ID)
      ?.classList.toggle("lca-compact", entry.contentRect.width < COMPACT_BELOW);
  });

  function ensureButton() {
    const header = findHeader();
    if (!header) return;

    const btn = document.createElement("button");
    btn.id = BTN_ID;
    btn.type = "button";
    btn.title = "Analyze Code";
    btn.setAttribute("aria-label", "Analyze Code");
    btn.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.2 1 3 9h4l-.7 6L13 6.8H8.6z"/></svg><span>Analyze Code</span>';
    btn.addEventListener("click", () => runAnalysis(false));

    const actions = findActions(header);
    if (actions === header) header.append(btn);
    else actions.prepend(btn);
    headerSize.disconnect();
    headerSize.observe(header);
  }

  function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = PANEL_ID;
      findHeader()?.after(panel);
    }
    return panel;
  }

  function renderLoading() {
    ensurePanel().innerHTML = `
      <div class="lca-card lca-loading" role="status">
        <div class="lca-spinner"></div>
        <div>Analyzing your submission…</div>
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
        ${isSetup ? "" : '<button type="button" class="lca-btn lca-retry">Try again</button>'}
        ${isSetup ? '<button type="button" class="lca-link lca-show-sample">See a sample first</button>' : ""}
      </div>
    `;
    qs(".lca-show-sample", panel)?.addEventListener("click", (event) => {
      event.target.remove();
      panel.insertAdjacentHTML(
        "beforeend",
        `<div class="lca-sample-note">Sample: ${escapeHtml(SAMPLE.title)}. This is not your submission.</div>` +
          resultHtml(SAMPLE.result, { passed: true })
      );
    });
    qs(".lca-retry", panel)?.addEventListener("click", () => runAnalysis(false));
    qs(".lca-open-settings", panel)?.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_SETTINGS" });
    });
  }

  function renderResult({ result, model, busyModel }, passed) {
    const panel = ensurePanel();
    const source = busyModel ? `${model} (${busyModel} was busy)` : model;
    panel.innerHTML = resultHtml(result, {
      passed,
      footer: `
        <span>${escapeHtml(source)} · AI can be wrong · Not affiliated with LeetCode</span>
        <span class="lca-links">
          <button type="button" class="lca-link lca-again">Re-analyze</button>
          <button type="button" class="lca-link lca-hide">Hide</button>
        </span>`,
    });
    qs(".lca-again", panel).addEventListener("click", () => runAnalysis(true));
    qs(".lca-hide", panel).addEventListener("click", () => panel.remove());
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
    qsa(`#${BTN_ID}, #${PANEL_ID}`).forEach((el) => el.remove());
  }

  function tick() {
    const { submissionId } = getPageInfo();
    if (submissionId !== shownSubmissionId) {
      shownSubmissionId = submissionId;
      removeUi(); // never show one submission's analysis on another
    }
    if (submissionId && !document.getElementById(BTN_ID)) ensureButton();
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
