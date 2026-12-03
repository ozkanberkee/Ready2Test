// Gherkin keywords (English + Turkish), taken from @cucumber/gherkin 39.1.0 gherkin-languages.json
// (MIT, Copyright (c) 2017 Cucumber Ltd and contributors — see THIRD_PARTY_NOTICES.md).
// Extend the lists to add another language. Hubs with scenario_language: tr use these words.
export const KEYWORDS = {
  "given": [
    "Given",
    "Mevcut",
    "Önceden",
    "Geçmişte",
    "Daha önce",
    "Halihazırda",
    "Zaten",
    "Sistemde",
    "Diyelim ki",
    "Varsayalım ki",
    "Farz edelim ki",
    "Kabul edelim ki",
    "Başlangıçta",
    "Varsayılan olarak",
    "Biliniyor ki"
  ],
  "when": [
    "When",
    "Eğer",
    "Eğer ki",
    "Ne zaman",
    "Ne zaman ki",
    "Şayet"
  ],
  "then": [
    "Then",
    "Beklenen",
    "O zaman",
    "Sonuç olarak",
    "Böylece",
    "Bunun üzerine",
    "Bu durumda",
    "O takdirde",
    "Şu halde",
    "Netice itibariyle",
    "Buna binaen"
  ],
  "and": [
    "And",
    "Ve",
    "Hem de",
    "Bir de",
    "Ayrıca",
    "İlaveten",
    "Buna ek olarak"
  ],
  "but": [
    "But",
    "Fakat",
    "Ama",
    "Ancak",
    "Yalnız",
    "Lakin",
    "Meğer ki",
    "Buna mukabil",
    "Aksi halde"
  ],
  "scenarioOutline": [
    "Scenario Outline",
    "Scenario Template",
    "Senaryo taslağı",
    "Senaryo şablonu"
  ],
  "examples": [
    "Examples",
    "Scenarios",
    "Örnekler",
    "Değerler"
  ],
  "feature": [
    "Feature",
    "Business Need",
    "Ability",
    "Özellik",
    "İş Gereksinimi",
    "Gereksinim",
    "İşlev",
    "Kullanıcı Hikayesi",
    "Yetenek",
    "Teknik Gereksinim"
  ],
  "scenario": [
    "Example",
    "Scenario",
    "Örnek",
    "Senaryo",
    "Durum",
    "Vaka"
  ],
  "background": [
    "Background",
    "Geçmiş",
    "Arka Plan",
    "Ön Koşul",
    "Önkoşul",
    "Önceki Durum",
    "Giriş",
    "Mukaddime",
    "Mevcut Durum"
  ],
  "rule": [
    "Rule",
    "Kural",
    "İş Kuralı",
    "Kaide",
    "Hüküm",
    "Madde"
  ]
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const startsWith = (list, end) => new RegExp(`^(${[...list].sort((a, b) => b.length - a.length).map(escape).join('|')})${end}`);
const STEP = ['given', 'when', 'then', 'and', 'but'].map((k) => [k[0].toUpperCase() + k.slice(1), startsWith(KEYWORDS[k], '\\s')]);

/** Step line/title → English keyword (Given/When/Then/And/But) or null. `*` counts as "And". */
export function stepKeyword(line) {
  // Overlaps such as "Eğer ki" and "Eğer" map to the same keyword; order does not matter.
  for (const [name, re] of STEP) if (re.test(line)) return name;
  return /^\*\s/.test(line) ? 'And' : null;
}

export const GHERKIN = {
  feature: startsWith([...KEYWORDS.feature, ...KEYWORDS.rule], ':'),
  scenario: startsWith([...KEYWORDS.scenarioOutline, ...KEYWORDS.scenario], ':'),
  outline: startsWith(KEYWORDS.scenarioOutline, ':'),
  background: startsWith(KEYWORDS.background, ':'),
  examples: startsWith(KEYWORDS.examples, ':'),
  step: startsWith(['*', ...['given', 'when', 'then', 'and', 'but'].flatMap((k) => KEYWORDS[k])], '\\s+'),
};
