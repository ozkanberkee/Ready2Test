/**
 * ŞABLON — Ready2Test/_shared/templates/performans.ts → <hub>/<test_dir>/lib/support/performans.ts
 * Performans eşikleri (test-standards §16). `projects.yaml` → `performans` tanımlıysa scaffold kurar.
 *
 * Kurallar:
 *  - Eşikler `projects.yaml`'dan (ya da env'den) gelir; testi yazan uydurmaz. Eşik yoksa senaryo yazılmaz.
 *  - Tek ölçüm karar vermez: istek `tekrar` kez (varsayılan 10) sırayla atılır, ilk ısınma ölçümü atılır, medyan ve
 *    p95 hesaplanır; eşik p95'e uygulanır. Ölçümler teste ek dosya olarak yazılır (trend için).
 *  - @performans senaryoları paralel yük altında ölçülmez: ayrı komutla (`npm run test:performans`), `workers: 1`.
 *  - Ölçüm yalnızca okuma isteklerinde ve test ortamında yapılır; yük testi değildir (eşzamanlı kullanıcı üretmez).
 */
import type { Page, TestInfo } from '@playwright/test';

export type Olcum = { ornek: number[]; medyan: number; p95: number; esik: number };

const yuzdelik = (dizi: number[], p: number) => {
  const s = [...dizi].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};

export async function sureOlc(
  ad: string,
  is: () => Promise<unknown>,
  esik: number,
  testInfo: TestInfo,
  tekrar = Number(process.env.PERF_TEKRAR ?? 10),
): Promise<Olcum> {
  await is(); // ısınma: bağlantı kurulumu, önbellek — ölçüme girmez
  const ornek: number[] = [];
  for (let i = 0; i < tekrar; i++) {
    const t0 = performance.now();
    await is();
    ornek.push(Math.round(performance.now() - t0));
  }
  const sonuc = { ornek, medyan: yuzdelik(ornek, 50), p95: yuzdelik(ornek, 95), esik };
  await testInfo.attach(`performans-${ad}`, { body: JSON.stringify(sonuc), contentType: 'application/json' });
  return sonuc;
}

/** Sayfa yükleme süresi: Navigation Timing `loadEventEnd` (ms). `ac` page object'in açma metodudur (step'te URL yok, §4.13). */
export async function sayfaYuklemeSuresi(page: Page, ac: () => Promise<unknown>): Promise<number> {
  await ac();
  await page.waitForLoadState('load');
  return page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return Math.round(n.loadEventEnd - n.startTime);
  });
}
