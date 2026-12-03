// Locator profile (test-standards §5.2): counts the selectors in page object / step files by robustness.
// Used by hub-check.mjs; importable on its own (no side effects).
export const STRUCTURAL_BUDGET = 25; // upper bound for the share of structural selectors among all locators (%)
// Styling classes (Tailwind/Bootstrap-like utility classes): they disappear when the design changes, meaning unchanged.
const STYLE_CLASS = /\.(?:text|bg|border|p[xytrbl]?|m[xytrbl]?|w|h|min-w|max-w|min-h|max-h|gap|space-[xy]|rounded|shadow|font|leading|tracking|justify|items|self|z|opacity|cursor|col|row-span|order)-[a-z0-9]|\.(?:flex|grid|hidden|block|inline|relative|absolute|underline|truncate|btn|btn-primary|btn-secondary)(?![\w-])/;
const STRUCTURAL_TAG = /^(div|span|p|li|ul|ol|a|section|article|td|tr|table|i|svg|button|input|label)(:visible)?$/;
// "// structural: <reason>" justifies a structural selector ("yapısal:" is accepted for hubs written before 0.27.0).
const JUSTIFIED = /(structural|yapısal):/;

/** Classifies one selector string. */
export function selectorClass(selector) {
  const s = selector.trim();
  if (STYLE_CLASS.test(s)) return 'style';
  if (STRUCTURAL_TAG.test(s)) return 'structural';
  if (/^#[\w-]+|\[(name|data-[\w-]+|for|type|href|id|aria-[\w-]+|role|placeholder|value)[\^$*]?=|label\[for/.test(s)) return 'attribute';
  if (/^\/\/|^xpath=/.test(s)) return 'xpath';
  return 'class';
}

/** [file, text] list → locator counts, styling-class places, unjustified structural selector places. */
export function locatorProfile(files) {
  const counts = { role: 0, label: 0, text: 0, testid: 0, attribute: 0, class: 0, style: 0, structural: 0, xpath: 0 };
  const style = [];
  const unjustifiedStructural = [];
  for (const [name, content] of files) {
    const lines = content.split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*)/.test(line)) return;
      const place = `${name}:${i + 1}`;
      for (const m of line.matchAll(/\bgetBy(Role|Label|Placeholder|Text|Title|AltText|TestId)\(/g)) {
        counts[{ Role: 'role', Label: 'label', Placeholder: 'label', TestId: 'testid' }[m[1]] ?? 'text']++;
      }
      for (const m of line.matchAll(/\.locator\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
        const cls = selectorClass(m[2]);
        counts[cls]++;
        if (cls === 'style') style.push(place);
        if (cls === 'structural' && !JUSTIFIED.test(line) && !(/^\s*\/\//.test(lines[i - 1] ?? '') && JUSTIFIED.test(lines[i - 1]))) unjustifiedStructural.push(place);
      }
    });
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, total, style, unjustifiedStructural };
}
