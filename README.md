# Complexity Analyzer for LeetCode

A Chrome extension that reviews your LeetCode submissions with Google Gemini. It adds an **⚡ Analyze Code** button to the submission page and shows:

- **Efficiency:** time and space complexity as growth graphs, with your solution next to the suggested one
- **Approach:** the pattern you used, the best one for the problem, and its key idea
- **Code style:** readability, structure, and concrete suggestions

It works with a free Gemini API key. You can see a sample analysis before adding one.

## Setup

1. Download or clone this repository.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select this folder.
3. The settings page opens. [Get a free Gemini API key](https://aistudio.google.com/app/apikey), paste it in, and click **Agree and save**.
4. Submit a solution on LeetCode and click **⚡ Analyze Code**.

To change the key or model later, click the extension's icon in the toolbar.

### Free or paid

A new Gemini key starts on Google's free tier, which has daily limits. The default model, `gemini-helium`, works on it. If it's overloaded, the extension retries, then uses another free tier model for that analysis and tells you which one. For higher limits or paid-only models, turn on billing in Google AI Studio and keep using the same key. Google bills you directly.

## Privacy

The full policy is in [PRIVACY.md](PRIVACY.md). In short:

- Your API key is kept in `chrome.storage.local` on your computer. It isn't in the source code, isn't synced, can't be read by the LeetCode page, and is sent only to Google.
- When you click Analyze, the problem text, your code, and the submission result go to the Gemini API. Google may use content sent on its free tier to improve its products; see the [Gemini API terms](https://ai.google.dev/gemini-api/terms).
- The extension reads your submission from LeetCode's own API using your existing login. Results are cached until you close the browser.

## How it works

| File | Role |
| --- | --- |
| `content.js`, `content.css` | Adds the button and collects the submission |
| `render.js` | Turns an analysis into the result card |
| `complexity.js` | Reads Big-O expressions and draws the graphs |
| `background.js` | Builds the prompt, calls Gemini, caches results |
| `gemini.js` | API requests, error messages, and saved settings |
| `settings.html`, `settings.js`, `settings.css` | Settings popup and page |
| `sample.html`, `sample.js`, `sample-data.js` | Sample analysis |

The graphs show the order of growth, not exact values. Every variable counts as input size, so `O(M * N)` is drawn as a quadratic curve. If an expression can't be read, only the text is shown.

## Development

To build the Chrome Web Store upload, run `sh store/package.sh`. The listing text and images are in `store/`.

There is no build step. After editing, reload the extension at `chrome://extensions` and refresh the LeetCode tab.

Run the tests with Node 20 or later:

```bash
node --test tests/*.mjs
```

Not affiliated with LeetCode or Google.
