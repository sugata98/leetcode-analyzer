import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Extension files are ES modules without a package.json, so load the source directly.
const source = await readFile(new URL("../gemini.js", import.meta.url), "utf8");
const gemini = await import("data:text/javascript," + encodeURIComponent(source));
const { DEFAULT_MODEL, FALLBACK_MODELS, modelTier, supportsThinkingLevel, listModels } = gemini;

test("the default and fallback models work with a free key", () => {
  for (const m of [DEFAULT_MODEL, ...FALLBACK_MODELS]) assert.equal(modelTier(m), "free", m);
});

test("labels paid-only models and leaves unknown ones unlabeled", () => {
  assert.equal(modelTier("gemini-4-carbon"), "paid");
  assert.equal(modelTier("gemini-4-neon"), "paid");
  assert.equal(modelTier("gemini-3.1-pro-preview"), "paid");
  assert.equal(modelTier("gemini-9-new"), "");
});

test("only models after 2.5 get a thinking level", () => {
  for (const m of ["gemini-helium", "gemini-3.8-flash", "gemini-4-carbon", "gemini-10-x"]) assert.ok(supportsThinkingLevel(m), m);
  for (const m of ["gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-1.5-pro"]) assert.ok(!supportsThinkingLevel(m), m);
});

test("lists only text models, default first", async () => {
  const names = ["gemini-3.8-flash", "gemini-helium", "gemini-4-carbon", "gemini-transcribe-1", "gemini-decision-2", "gemini-3.8-flash-tts", "gemma-3"];
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }));
  assert.deepEqual(await listModels("k"), ["gemini-helium", "gemini-4-carbon", "gemini-3.8-flash"]);
});
