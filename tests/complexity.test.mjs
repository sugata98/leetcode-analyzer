// Run with: node --test tests/*.mjs
import test from "node:test";
import assert from "node:assert/strict";
import "../complexity.js";

const { parse, classify, compareGrowth, extractBigO, chartSvg } = globalThis.LCAComplexity;

const CASES = {
  const: ["O(1)", "O(26)", "O(2^31)", "O(α(N))", "O(1) extra space"],
  log: ["O(log N)", "O(logn)", "O(log(min(m, n)))", "O(log₂ n)", "O(log^2 N)", "O(log log n)", "O(log(M*N))"],
  sqrt: ["O(sqrt(N))", "O(√n)", "O(n^0.5)", "O(n^(1/2))"],
  linear: ["O(N)", "O(n)", "O(M + N)", "O(V+E)", "O(26 * N)", "O(N + log N)", "O(nums)", "O(|V| + |E|)", "O(max(M, N))", "O(N * α(N))", "Θ(n)", "O(H)", "O(len(word))", "O(N) average, O(N^2) worst"],
  nlogn: ["O(N log N)", "O(NlogN)", "O(n*log(n))", "O(N log K)", "O((V + E) log V)", "O(N·log N)", "O(N log^2 N)", "O(N log2(N))", "O(log(N!))"],
  quadratic: ["O(N^2)", "O(n²)", "O(M * N)", "O(MN)", "O(mn)", "O(N^2 log N)", "O(N * target)", "O(N^1.5)", "O(N(N+1)/2)", "O(n**2)", "O(rows * cols)"],
  cubic: ["O(N^3)", "O(N^2 * M)", "O(n³)", "O(N^4)", "O(N * M * K)"],
  exponential: ["O(2^N)", "O(N * 2^N)", "O(4^N / sqrt(N))", "O(3^(N/2))", "O(2ⁿ)", "O(N^(T/M))"],
  factorial: ["O(N!)", "O(N * N!)", "O(N^N)"],
};

for (const [id, inputs] of Object.entries(CASES)) {
  for (const input of inputs) {
    test(`${input} is ${id}`, () => {
      const g = parse(input);
      assert.ok(g, "did not parse");
      assert.equal(classify(g), id);
    });
  }
}

test("unreadable text gives no chart instead of a wrong one", () => {
  for (const s of ["", null, undefined, "—", "linear", "O(", "O()", "O(N choose K)", "O(C(N, K)) @"]) {
    assert.equal(parse(s), null, String(s));
  }
});

test("orders growth rates", () => {
  const order = ["O(1)", "O(log N)", "O(sqrt(N))", "O(N)", "O(N log N)", "O(N^2)", "O(N^2 log N)", "O(N^3)", "O(2^N)", "O(3^N)", "O(N!)"].map(parse);
  for (let i = 1; i < order.length; i++) assert.equal(compareGrowth(order[i - 1], order[i]), -1);
  assert.equal(compareGrowth(parse("O(n)"), parse("O(M + N)")), 0);
});

test("extracts one balanced Big-O", () => {
  assert.equal(extractBigO("O(log(min(m, n))) time"), "O(log(min(m, n)))");
});

test("charts stay inside the plot and never include model text", () => {
  for (const [input] of Object.values(CASES)) {
    const svg = chartSvg(parse(input), parse("O(1)"));
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    for (const [, x, y] of svg.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)) {
      assert.ok(+x >= 0 && +x <= 200 && +y >= 0 && +y <= 150, `${input}: ${x},${y}`);
    }
  }
  assert.doesNotMatch(chartSvg(parse("O(evil)"), null), /evil/);
});
