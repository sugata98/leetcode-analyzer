# Chrome Web Store listing

Copy these into the [developer dashboard](https://chrome.google.com/webstore/devconsole).

## Store listing

**Title and summary** come from `manifest.json`.

**Description**

```
See how efficient your LeetCode solution really is.

Complexity Analyzer adds an Analyze Code button to your LeetCode submission page. Click it to get:

• Efficiency: your time and space complexity as growth graphs, next to the suggested solution
• Approach: the pattern you used, the best one for the problem, and its key idea
• Code style: readability, structure, and concrete suggestions

It works on accepted and failed submissions, in light and dark mode.

HOW IT WORKS
The analysis comes from Google Gemini, using your own Gemini API key. A key is free to create in Google AI Studio, and the default model works on Google's free tier, which has daily limits. You can see a sample analysis before adding a key.

PRIVACY
When you click Analyze Code, the problem, your code, and its result are sent to Google's Gemini API. None of that is sent until you click. Your key is stored in your browser and sent only to Google. There is no tracking, no ads, and no developer server.

AI can be wrong, so treat the analysis as a second opinion.

This is an independent, open source project. It is not affiliated with or endorsed by LeetCode or Google.
Source code: https://github.com/sugata98/leetcode-analyzer
```

- **Category:** Developer Tools
- **Language:** English
- **Homepage URL:** https://github.com/sugata98/leetcode-analyzer
- **Support URL:** https://github.com/sugata98/leetcode-analyzer/issues
- **Screenshots:** `screenshot-1.png` to `screenshot-4.png`
- **Small promo tile:** `promo-440x280.png`

## Privacy

**Single purpose**

```
Analyzes the user's own LeetCode submission when they click a button, and shows its time and space complexity, approach, and code style on the submission page.
```

**storage justification**

```
Saves the user's Gemini API key and chosen model in the browser, and keeps finished analyses until the browser closes so the same submission isn't sent twice.
```

**Host permission justification**

```
https://generativelanguage.googleapis.com/ is Google's Gemini API. The extension sends the submission there to create the analysis, and checks the user's API key. The content script runs on https://leetcode.com/problems/ to add the Analyze Code button, read the user's submission, and show the result.
```

**Data usage:** tick these two, and leave the rest unticked.

- Authentication information (the user's Gemini API key)
- Website content (the problem and the user's submitted code)

Then tick all three certifications. They match how the extension works.

**Privacy policy URL:** https://github.com/sugata98/leetcode-analyzer/blob/main/PRIVACY.md

## Distribution

Free, public, all regions.

## Test instructions

Leave the username and password empty.

```
1. No key needed: click the extension icon, then "See a sample" for a full analysis.
2. For a live one: create a free key at https://aistudio.google.com/app/apikey, paste it in the extension settings, and click "Agree and save".
3. Sign in to LeetCode, open any problem at https://leetcode.com/problems/, submit a solution, and click "Analyze Code" on the submission page.
```
