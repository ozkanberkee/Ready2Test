/**
 * ŞABLON — Ready2Test/_shared/templates/a11y.ts → <hub>/<test_dir>/lib/support/a11y.ts
 * Erişilebilirlik denetimi (test-standards §14). `projects.yaml` → `a11y` açıksa scaffold kurar.
 * Bağımlılık: `@axe-core/playwright` (dev dependency).
 *
 * Kullanım (step katmanında — page object assertion içermez, §5.4):
 *   const sonuc = await erisilebilirlikDenetle(page, testInfo, { kapsam: '#main' });
 *   expect(sonuc.engelleyen, ozetle(sonuc.engelleyen)).toEqual([]);
 *
 * Kurallar:
 *  - Yalnızca `esik` ve üstü etki (varsayılan: serious → serious + critical) testi kırar; daha düşük etkiler
 *    rapora eklenir (testInfo ek dosyası), kırmızı yapmaz.
 *  - İstisnalar yalnızca `<test_dir>/a11y-istisnalar.json` ile: { "<kural-id>": { "seçici": "<css>", "gerekçe": "…",
 *    "onaylayan": "<ad>", "tarih": "YYYY-MM-DD" } }. Seçicisi olmayan (kuralı tümden kapatan) istisna kabul edilmez.
 *  - Sayfanın etkileşimden sonraki durumu (açık modal, hata mesajı) ayrıca denetlenebilir; denetim her zaman
 *    senaryonun gösterdiği ekran durumunda yapılır.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';

type Etki = 'minor' | 'moderate' | 'serious' | 'critical';
const SIRA: Etki[] = ['minor', 'moderate', 'serious', 'critical'];

export type Ihlal = { kural: string; etki: Etki; aciklama: string; yardim: string; ogeler: string[] };
export type A11ySonuc = { engelleyen: Ihlal[]; diger: Ihlal[]; istisnaUygulanan: string[] };

type Istisna = { seçici: string; gerekçe: string; onaylayan: string; tarih: string };
const istisnaDosyasi = path.resolve(__dirname, '../../a11y-istisnalar.json');

function istisnalar(): Record<string, Istisna> {
  if (!fs.existsSync(istisnaDosyasi)) return {};
  const ham = JSON.parse(fs.readFileSync(istisnaDosyasi, 'utf8')) as Record<string, Istisna>;
  for (const [kural, ist] of Object.entries(ham)) {
    if (!ist.seçici || !ist.gerekçe || !ist.onaylayan) {
      throw new Error(`a11y-istisnalar.json: "${kural}" için seçici, gerekçe ve onaylayan zorunlu`);
    }
  }
  return ham;
}

export async function erisilebilirlikDenetle(
  page: Page,
  testInfo: TestInfo,
  secenek: { kapsam?: string; etiketler?: string[]; esik?: Etki } = {},
): Promise<A11ySonuc> {
  const esik = secenek.esik ?? (process.env.A11Y_ESIK as Etki | undefined) ?? 'serious';
  const ist = istisnalar();
  let builder = new AxeBuilder({ page }).withTags(secenek.etiketler ?? ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (secenek.kapsam) builder = builder.include(secenek.kapsam);
  for (const i of Object.values(ist)) builder = builder.exclude(i.seçici);
  const sonuc = await builder.analyze();

  const ihlaller: Ihlal[] = sonuc.violations.map((v) => ({
    kural: v.id,
    etki: (v.impact ?? 'minor') as Etki,
    aciklama: v.description,
    yardim: v.helpUrl,
    ogeler: v.nodes.map((n) => n.target.join(' ')).slice(0, 10),
  }));
  const kirar = (i: Ihlal) => SIRA.indexOf(i.etki) >= SIRA.indexOf(esik);
  const rapor: A11ySonuc = {
    engelleyen: ihlaller.filter(kirar),
    diger: ihlaller.filter((i) => !kirar(i)),
    istisnaUygulanan: Object.keys(ist),
  };
  await testInfo.attach('a11y', { body: JSON.stringify({ url: page.url(), esik, ...rapor }, null, 2), contentType: 'application/json' });
  return rapor;
}

/** Assertion mesajı: kural, etki ve ilk öğeler — kırmızı testte neyin düzeltileceği okunur olsun. */
export function ozetle(ihlaller: Ihlal[]): string {
  if (!ihlaller.length) return 'erişilebilirlik ihlali yok';
  return ihlaller.map((i) => `${i.etki} ${i.kural}: ${i.aciklama} → ${i.ogeler.slice(0, 3).join(', ')}`).join('\n');
}
