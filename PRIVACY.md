# Privacy policy

**Complexity Analyzer for LeetCode**, last updated December 23, 2026

This extension analyzes your LeetCode submissions with Google Gemini, using your own Gemini API key. The developer has no server and receives none of your data. There is no analytics, tracking, or advertising.

## What the extension uses

| Data | Why | Where it goes |
| --- | --- | --- |
| The problem's title and description, your submitted code, its language, and its result (status, tests passed, runtime, memory) | To create the analysis | Google's Gemini API, only when you click **Analyze Code**, **Re-analyze**, or **Try again** |
| Your Gemini API key | To call the Gemini API | Stored in your browser and sent only to Google |
| Your chosen model and the list of available models | To remember your settings | Stored in your browser |
| Finished analyses | To avoid sending the same submission twice | Kept in memory until you close the browser |

The extension runs only on LeetCode problem pages. To read your submission, it asks LeetCode for it using the login you already have in the browser, including LeetCode's own security token. That token goes only to LeetCode. The extension never sees your LeetCode password.

## Who receives data

Only Google, as described above. Google handles it under the [Gemini API terms](https://ai.google.dev/gemini-api/terms) and its [privacy policy](https://policies.google.com/privacy). On the free tier, Google may use what you send to improve its products, and people may review it. Don't analyze code you need to keep confidential.

Your data is never sold, used for advertising, used to judge creditworthiness, or shared with anyone else.

## Security and deletion

All requests use HTTPS. Your API key is stored in Chrome's extension storage, where websites can't read it. The extension doesn't add its own encryption, so someone with access to your computer account could read it.

To delete the key, open the extension's settings and click **Remove key**. Uninstalling the extension deletes everything it stored. To delete the key itself, use [Google AI Studio](https://aistudio.google.com/app/apikey).

## Limited Use

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Changes and questions

Changes to this policy are published on this page with a new date. For questions, [open an issue on GitHub](https://github.com/sugata98/leetcode-analyzer/issues).

This extension is not affiliated with or endorsed by LeetCode or Google.
