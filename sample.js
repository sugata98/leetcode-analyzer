const { title, code, result } = globalThis.LCASample;
document.getElementById("title").textContent = title;
document.getElementById("code").textContent = code;
document.getElementById("lca-analysis-panel").innerHTML = globalThis.LCARender.resultHtml(result, {
  passed: true,
  footer: "<span>A written example, not a live Gemini result</span>",
});

// content.css follows LeetCode's "dark" class, so match the system theme here.
const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => document.documentElement.classList.toggle("dark", dark.matches);
dark.addEventListener("change", applyTheme);
applyTheme();
