// Gemini settings and helpers shared by the service worker and the settings page.
// The API key lives in chrome.storage.local. Never put a key in this file.

export const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_MODEL = "gemini-3.8-flash";

// Shown until a key is verified; after that the list comes from the API.
export const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
];

export class GeminiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // NO_KEY | BAD_KEY | MODEL | QUOTA | NETWORK | TIMEOUT | API
  }
}

export async function getSettings() {
  const { apiKey = "", model = DEFAULT_MODEL, models = FALLBACK_MODELS } =
    await chrome.storage.local.get(["apiKey", "model", "models"]);
  return { apiKey, model, models };
}

async function toGeminiError(res) {
  let message = "";
  try {
    message = (await res.json())?.error?.message || "";
  } catch {
    // Not JSON; the status code is all we have.
  }
  if (res.status === 401 || res.status === 403 || /api key/i.test(message)) {
    return new GeminiError(
      "BAD_KEY",
      `Google rejected the API key. ${message}`.trim()
    );
  }
  if (res.status === 404) {
    return new GeminiError(
      "MODEL",
      "This Gemini model isn't available. Pick another one in settings."
    );
  }
  if (res.status === 429) {
    return new GeminiError(
      "QUOTA",
      "Gemini rate limit or quota reached. Wait a minute, or pick another model in settings."
    );
  }
  if (res.status === 503) {
    return new GeminiError("API", "Gemini is overloaded right now. Try again shortly.");
  }
  return new GeminiError("API", `Gemini API error ${res.status}. ${message.slice(0, 300)}`);
}

// The key goes in a header, not the URL, so it stays out of logs and history.
export async function geminiFetch(path, apiKey, { body, timeoutMs = 15000 } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err.name === "TimeoutError") {
      throw new GeminiError(
        "TIMEOUT",
        "Gemini took too long to respond. Try again, or pick a faster model in settings."
      );
    }
    throw new GeminiError("NETWORK", "Couldn't reach Gemini. Check your internet connection.");
  }
  if (!res.ok) throw await toGeminiError(res);
  return res.json();
}

// Doubles as the key check: a bad key fails here.
export async function listModels(apiKey) {
  const data = await geminiFetch("models?pageSize=1000", apiKey);
  return (data.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter(
      (name) =>
        name.startsWith("gemini-") &&
        !/image|banana|tts|audio|live|embedding|robotics|computer-use|omni/.test(name)
    )
    .sort()
    .reverse();
}
