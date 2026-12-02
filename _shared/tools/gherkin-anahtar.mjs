// Gherkin anahtar sözcükleri (İngilizce + Türkçe), @cucumber/gherkin 39.1.0 gherkin-languages.json dosyasından
// alındı (MIT, Copyright (c) 2017 Cucumber Ltd and contributors — bkz. THIRD_PARTY_NOTICES.md).
// Başka dil eklemek için listeleri genişlet. scenario_language: tr hub'ları bu sözcükleri kullanır.
export const ANAHTAR_SOZCUK = {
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

const kac = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bas = (liste, son) => new RegExp(`^(${[...liste].sort((a, b) => b.length - a.length).map(kac).join('|')})${son}`);
const ADIM = ['given', 'when', 'then', 'and', 'but'].map((k) => [k[0].toUpperCase() + k.slice(1), bas(ANAHTAR_SOZCUK[k], '\\s')]);

/** Adım satırı/başlığı → İngilizce anahtar (Given/When/Then/And/But) ya da null. `*` "And" sayılır. */
export function adimAnahtari(satir) {
  // "Eğer ki" ve "Eğer" gibi örtüşmelerde sonuç aynı anahtar; sıra önemli değil.
  for (const [ad, re] of ADIM) if (re.test(satir)) return ad;
  return /^\*\s/.test(satir) ? 'And' : null;
}

export const GHERKIN = {
  feature: bas([...ANAHTAR_SOZCUK.feature, ...ANAHTAR_SOZCUK.rule], ':'),
  senaryo: bas([...ANAHTAR_SOZCUK.scenarioOutline, ...ANAHTAR_SOZCUK.scenario], ':'),
  outline: bas(ANAHTAR_SOZCUK.scenarioOutline, ':'),
  arkaPlan: bas(ANAHTAR_SOZCUK.background, ':'),
  ornekler: bas(ANAHTAR_SOZCUK.examples, ':'),
  adim: bas(['*', ...['given', 'when', 'then', 'and', 'but'].flatMap((k) => ANAHTAR_SOZCUK[k])], '\\s+'),
};
