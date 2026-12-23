// Turns Big-O strings such as "O(N log N)" into growth rates, and draws them.
// Loaded before content.js; also loaded by the tests.

(function () {
  // Every variable counts as "n", so O(M * N) grows like n^2.
  // Growth = n!^fact * 2^(exp * n) * n^pow * (log n)^log. `c` is set for plain numbers.
  const constant = (c) => ({ fact: 0, exp: 0, pow: 0, log: 0, c });
  const growth = (g) => ({ fact: 0, exp: 0, pow: 0, log: 0, c: null, ...g });
  const KEYS = ["fact", "exp", "pow", "log"];

  function compareGrowth(a, b) {
    for (const k of KEYS) {
      if (Math.abs(a[k] - b[k]) > 1e-9) return a[k] < b[k] ? -1 : 1;
    }
    return 0;
  }
  const larger = (a, b) => (compareGrowth(a, b) >= 0 ? a : b);
  const smaller = (a, b) => (compareGrowth(a, b) <= 0 ? a : b);

  function combine(a, b, sign) {
    if (a.c !== null && b.c !== null) return constant(sign > 0 ? a.c * b.c : a.c / b.c);
    const g = growth({});
    for (const k of KEYS) g[k] = a[k] + sign * b[k];
    return g;
  }

  function power(base, e) {
    if (e.c !== null) {
      if (base.c !== null) return constant(base.c ** e.c);
      const g = growth({});
      for (const k of KEYS) g[k] = base[k] * e.c;
      return g;
    }
    if (base.c !== null) {
      if (base.c <= 1) return constant(1);
      const bits = Math.log2(base.c);
      if (e.fact || e.exp || e.pow > 1 || (e.pow === 1 && e.log > 0)) return growth({ fact: 1 });
      if (e.pow === 0 && e.log === 1) return growth({ pow: bits }); // 2^(log n) = n
      return growth({ exp: e.pow > 0 && e.pow < 1 ? bits / 2 : bits });
    }
    return e.pow > 0 ? growth({ fact: 1 }) : growth({ exp: 10 }); // n^n, or n^(t/m)
  }

  function logarithm(a) {
    if (a.c !== null) return constant(Math.log2(a.c));
    if (a.fact) return growth({ pow: 1, log: 1 });
    if (a.exp) return growth({ pow: 1 });
    if (a.pow) return growth({ log: 1 });
    return growth({ log: 0.5 }); // log log n
  }

  const FUNCTIONS = new Set(["log", "lg", "ln", "sqrt", "min", "max", "alpha"]);

  function tokenize(text) {
    const s = text
      .replace(/[⁰¹²³⁴-⁹ⁿ]+/g, (m) =>
        "^" + [...m].map((ch) => (ch === "ⁿ" ? "n" : "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(ch))).join(""))
      .replace(/[×·⋅∗]/g, "*")
      .replace(/√/g, " sqrt ")
      .replace(/α/g, " alpha ")
      .replace(/\*\*/g, "^")
      .replace(/[|{}\\]/g, " ")
      .replace(/log(?:_?(?:2|10|₂)(?![0-9]))?|sqrt/gi, (m) => ` ${m.slice(0, m[0] === "l" || m[0] === "L" ? 3 : 4)} `);
    const tokens = s.match(/[0-9]+(?:\.[0-9]+)?|[a-z_][a-z0-9_]*|\S/gi) || [];
    return tokens.flatMap((t) => {
      if (FUNCTIONS.has(t.toLowerCase())) return [t.toLowerCase()];
      return /^(?:[A-Z]{2,3}|[mnk]{2})$/.test(t) ? [...t] : [t]; // "MN" means M * N
    });
  }

  function parseExpression(text) {
    const tokens = tokenize(text);
    let i = 0;
    const isName = (t) => /^[a-z_]/i.test(t || "");
    const fail = () => {
      throw new Error("unsupported Big-O");
    };
    const expect = (t) => (tokens[i] === t ? i++ : fail());

    function sum() {
      let g = product();
      while (tokens[i] === "+" || tokens[i] === "-") {
        i++;
        g = larger(g, product());
      }
      return g;
    }

    function product() {
      let g = factor();
      for (;;) {
        const t = tokens[i];
        if (t === "*" || t === "/") {
          i++;
          g = combine(g, factor(), t === "*" ? 1 : -1);
        } else if (t === "(" || isName(t) || /^[0-9]/.test(t || "")) {
          // "N log N" multiplies; "N choose K" is a phrase we can't read.
          if (isName(t) && t.length > 1 && !FUNCTIONS.has(t)) fail();
          g = combine(g, factor(), 1);
        } else {
          return g;
        }
      }
    }

    function factor() {
      let g = atom();
      for (;;) {
        if (tokens[i] === "!") {
          i++;
          g = g.c !== null ? constant(1) : growth({ fact: 1 });
        } else if (tokens[i] === "^") {
          i++;
          return power(g, factor());
        } else {
          return g;
        }
      }
    }

    function args() {
      expect("(");
      const list = [sum()];
      while (tokens[i] === ",") {
        i++;
        list.push(sum());
      }
      expect(")");
      return list;
    }

    function atom() {
      const t = tokens[i++];
      if (t === "(") {
        const g = sum();
        expect(")");
        return g;
      }
      if (/^[0-9]/.test(t || "")) return constant(parseFloat(t));
      if (t === "min" || t === "max") return args().reduce(t === "min" ? smaller : larger);
      if (t === "alpha") {
        args();
        return constant(1); // inverse Ackermann: constant in practice
      }
      if (t === "sqrt") return power(tokens[i] === "(" ? args()[0] : atom(), constant(0.5));
      if (FUNCTIONS.has(t)) {
        let exponent = 1;
        if (tokens[i] === "^") {
          i++; // log^2 n
          exponent = parseFloat(tokens[i++]) || fail();
        }
        const inner = tokens[i] === "(" ? args()[0] : factor();
        return power(logarithm(inner), constant(exponent));
      }
      if (isName(t)) {
        if (t.length > 1 && tokens[i] === "(") args(); // len(word) is just a size
        return growth({ pow: 1 });
      }
      return fail();
    }

    const g = sum();
    if (i < tokens.length) fail();
    return g;
  }

  // The first O(...) in the text, parentheses included, or "" if there is none.
  function extractBigO(text) {
    const s = String(text || "");
    const start = s.search(/[OΘΩ]\s*\(/);
    if (start < 0) return "";
    let depth = 0;
    for (let i = s.indexOf("(", start); i < s.length; i++) {
      if (s[i] === "(") depth++;
      if (s[i] === ")" && --depth === 0) return s.slice(start, i + 1);
    }
    return "";
  }

  function parse(text) {
    const bigO = extractBigO(text);
    if (!bigO) return null;
    try {
      const g = parseExpression(bigO.slice(bigO.indexOf("(") + 1, -1));
      return KEYS.every((k) => Number.isFinite(g[k])) ? g : null;
    } catch {
      return null;
    }
  }

  // Curve shapes on a 0..1 square. They show the order of growth, not exact values:
  // at a true scale n^2 and 2^n would sit on top of each other.
  const CURVES = {
    const: { label: "O(1)", y: () => 0.05 },
    log: { label: "O(log n)", y: (x) => (0.26 * Math.log(1 + 15 * x)) / Math.log(16) },
    sqrt: { label: "O(√n)", y: (x) => 0.48 * Math.sqrt(x) },
    linear: { label: "O(n)", y: (x) => x },
    nlogn: { label: "O(n log n)", y: (x) => 1.09 * x * Math.log(1 + 6 * x) },
    quadratic: { label: "O(n²)", y: (x) => 5 * x * x },
    cubic: { label: "O(n³)", y: (x) => 20 * x ** 3 },
    exponential: { label: "O(2ⁿ)", y: (x) => (2 ** (17 * x) - 1) / 30 },
    factorial: { label: "O(n!)", y: (x) => (2 ** (34 * x) - 1) / 60 },
  };
  const BACKDROP = ["const", "log", "linear", "nlogn", "quadratic", "exponential", "factorial"];

  function classify(g) {
    if (g.fact > 0) return "factorial";
    if (g.exp > 0) return "exponential";
    if (g.pow > 2) return "cubic";
    if (g.pow > 1) return "quadratic";
    if (g.pow === 1) return g.log > 0 ? "nlogn" : "linear";
    if (g.pow > 0) return "sqrt";
    return g.log > 0 ? "log" : "const";
  }

  const W = 200;
  const H = 150;
  const PAD = 5;

  function curvePath(id) {
    const f = CURVES[id].y;
    // Stop exactly where the curve leaves the top of the plot.
    let end = 1;
    if (f(1) > 1) {
      let lo = 0;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + end) / 2;
        if (f(mid) > 1) end = mid;
        else lo = mid;
      }
    }
    const steps = 40;
    let d = "";
    for (let k = 0; k <= steps; k++) {
      const x = (end * k) / steps;
      const px = PAD + x * (W - 2 * PAD);
      const py = H - PAD - Math.min(1, f(x)) * (H - 2 * PAD);
      d += `${k ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    return d;
  }

  // Only fixed labels and numbers go into this markup, never text from the model.
  // `suggested` is null when there is nothing better to show.
  function chartSvg(current, suggested) {
    const cur = classify(current);
    const sug = suggested && classify(suggested);
    const faint = BACKDROP.filter((id) => id !== cur && id !== sug)
      .map((id) => {
        const d = curvePath(id);
        return `<g class="lca-curve"><title>${CURVES[id].label}</title><path class="lca-hit" d="${d}"/><path class="lca-faint" d="${d}"/></g>`;
      })
      .join("");
    const line = (id, cls, who) =>
      `<g><title>${who}: ${CURVES[id].label}</title><path class="${cls}" d="${curvePath(id)}"/></g>`;
    const label = sug
      ? `Growth curves. Yours: ${CURVES[cur].label}. Suggested: ${CURVES[sug].label}.`
      : `Growth curves. Yours: ${CURVES[cur].label}.`;
    return `<svg class="lca-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
      <path class="lca-axis" d="M${PAD} ${PAD}V${H - PAD}H${W - PAD}"/>
      ${faint}
      ${line(cur, "lca-yours", "Yours")}
      ${sug ? line(sug, "lca-suggested", "Suggested") : ""}
    </svg>`;
  }

  globalThis.LCAComplexity = { extractBigO, parse, compareGrowth, classify, chartSvg };
})();
