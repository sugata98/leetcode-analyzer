import { getSettings, listModels, modelTier } from "./gemini.js";

const $ = (id) => document.getElementById(id);
const keyInput = $("key");
const modelSelect = $("model");
const saveBtn = $("save");
const removeBtn = $("remove");
const toggleBtn = $("toggle");

function setStatus(text, kind = "") {
  $("status").textContent = text;
  $("status").className = kind;
}

const TIER_LABEL = { free: " (free tier)", paid: " (paid only)", "": "" };

function showModelHint() {
  $("model-hint").textContent =
    modelTier(modelSelect.value) === "paid"
      ? "This model needs a key with billing turned on."
      : "";
}
modelSelect.addEventListener("change", showModelHint);

// The saved key is never put back in the field; only its last 4 characters show.
function render({ apiKey, model, models }) {
  keyInput.value = "";
  keyInput.placeholder = apiKey ? `Saved (ends in ${apiKey.slice(-4)})` : "Paste your key";
  removeBtn.hidden = !apiKey;
  $("steps").hidden = Boolean(apiKey);
  // Saving a first key is also the user's agreement to the notice above the button.
  saveBtn.textContent = apiKey ? "Save" : "Agree and save";
  const names = [...new Set([...models, model])];
  modelSelect.replaceChildren(
    ...names.map((name) => new Option(name + TIER_LABEL[modelTier(name)], name, false, name === model))
  );
  showModelHint();
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const saved = await getSettings();
  const apiKey = keyInput.value.trim() || saved.apiKey;
  const model = modelSelect.value;
  if (!apiKey) {
    setStatus("Paste your Gemini API key first.", "bad");
    keyInput.focus();
    return;
  }

  saveBtn.disabled = true;
  setStatus("Checking the key with Google…");
  try {
    const models = await listModels(apiKey);
    await chrome.storage.local.set({ apiKey, model, models: models.length ? models : saved.models });
    if (models.length && !models.includes(model)) {
      setStatus("Key saved, but it can't use this model. Pick another one.", "bad");
    } else {
      setStatus("Saved. You're ready to analyze.", "good");
    }
    render(await getSettings());
  } catch (err) {
    if (err.code === "BAD_KEY") {
      setStatus("Google rejected this key, so it wasn't saved. Check it and try again.", "bad");
    } else {
      // Offline or a Google hiccup says nothing about the key, so keep it.
      await chrome.storage.local.set({ apiKey, model });
      setStatus(`Saved, but the key couldn't be checked. ${err.message}`, "bad");
      render(await getSettings());
    }
  } finally {
    saveBtn.disabled = false;
  }
});

removeBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove(["apiKey", "models"]);
  render(await getSettings());
  setStatus("Key removed from this browser.");
});

toggleBtn.addEventListener("click", () => {
  const show = keyInput.type === "password";
  keyInput.type = show ? "text" : "password";
  toggleBtn.textContent = show ? "Hide" : "Show";
  toggleBtn.setAttribute("aria-pressed", String(show));
});

render(await getSettings());
