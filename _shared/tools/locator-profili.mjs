// Locator profili (test-standards §5.2): page object / step dosyalarındaki seçicileri dayanıklılığa göre sayar.
// hub-denetim.mjs kullanır; tek başına içe aktarılabilir (yan etkisiz).
export const YAPISAL_BUTCE = 25; // yapısal seçicilerin tüm locator'lara oranı için üst sınır (%)
// Görünüm sınıfları (Tailwind/Bootstrap benzeri yardımcı sınıflar): tasarım değişince anlamı değişmeden kaybolur.
const STIL_SINIFI = /\.(?:text|bg|border|p[xytrbl]?|m[xytrbl]?|w|h|min-w|max-w|min-h|max-h|gap|space-[xy]|rounded|shadow|font|leading|tracking|justify|items|self|z|opacity|cursor|col|row-span|order)-[a-z0-9]|\.(?:flex|grid|hidden|block|inline|relative|absolute|underline|truncate|btn|btn-primary|btn-secondary)(?![\w-])/;
const YAPISAL_ETIKET = /^(div|span|p|li|ul|ol|a|section|article|td|tr|table|i|svg|button|input|label)(:visible)?$/;

/** Bir seçici dizesini sınıflar. */
export function seciciSinifi(secici) {
  const s = secici.trim();
  if (STIL_SINIFI.test(s)) return 'stil';
  if (YAPISAL_ETIKET.test(s)) return 'yapisal';
  if (/^#[\w-]+|\[(name|data-[\w-]+|for|type|href|id|aria-[\w-]+|role|placeholder|value)[\^$*]?=|label\[for/.test(s)) return 'oznitelik';
  if (/^\/\/|^xpath=/.test(s)) return 'xpath';
  return 'sinif';
}

/** [dosya, metin] listesi → locator sayımı, stil sınıfı yerleri, gerekçesiz yapısal seçici yerleri. */
export function locatorProfili(dosyalar) {
  const sayim = { role: 0, etiket: 0, metin: 0, testid: 0, oznitelik: 0, sinif: 0, stil: 0, yapisal: 0, xpath: 0 };
  const stil = [];
  const gerekcesizYapisal = [];
  for (const [ad, metin] of dosyalar) {
    const satirlar = metin.split('\n');
    satirlar.forEach((satir, i) => {
      if (/^\s*(\/\/|\*)/.test(satir)) return;
      const yer = `${ad}:${i + 1}`;
      for (const m of satir.matchAll(/\bgetBy(Role|Label|Placeholder|Text|Title|AltText|TestId)\(/g)) {
        sayim[{ Role: 'role', Label: 'etiket', Placeholder: 'etiket', TestId: 'testid' }[m[1]] ?? 'metin']++;
      }
      for (const m of satir.matchAll(/\.locator\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
        const sinif = seciciSinifi(m[2]);
        sayim[sinif]++;
        if (sinif === 'stil') stil.push(yer);
        if (sinif === 'yapisal' && !/yapısal:/.test(satir) && !/^\s*\/\/.*yapısal:/.test(satirlar[i - 1] ?? '')) gerekcesizYapisal.push(yer);
      }
    });
  }
  const toplam = Object.values(sayim).reduce((a, b) => a + b, 0);
  return { sayim, toplam, stil, gerekcesizYapisal };
}

