/**
 * ŞABLON — Ready2Test/_shared/templates/gorsel.ts → <hub>/<test_dir>/lib/support/gorsel.ts
 * Görsel regresyon (test-standards §15). `projects.yaml` → `gorsel` açıksa scaffold kurar.
 *
 * Kullanım (step katmanında):
 *   await gorselKarsilastir(page, 'admin-giris', { maske: [page.locator('.saat')] });
 *
 * Kurallar:
 *  - Referans görüntü (baseline) ilk kez ya da bilinçli bir tasarım değişikliğinden sonra yalnızca kullanıcı onayıyla
 *    `npm run test:gorsel -- --update-snapshots` ile üretilir. Kırmızı bir görsel testi yeşile döndürmek için referans
 *    güncellemek, assertion gevşetmekle aynıdır (§10 MUTLAK YASAK) — fark önce insan tarafından incelenir.
 *  - Referanslar platforma bağlıdır (font, anti-aliasing). Üretildikleri ortamda (CI imajı) karşılaştırılır;
 *    `snapshotPathTemplate` platformu yol içinde tutar.
 *  - Değişken içerik (tarih, saat, kimlik, run-scoped test verisi, sayaçlar) maskelenir; maskelenemiyorsa ekran
 *    görsel teste uygun değildir.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export async function gorselKarsilastir(
  page: Page,
  ad: string,
  secenek: { maske?: Locator[]; tamSayfa?: boolean; izinliPiksel?: number } = {},
) {
  // Yazı imleci, animasyon ve web fontlarının yüklenmesi farkları üretmesin.
  await page.evaluate(() => document.fonts?.ready);
  await expect(page).toHaveScreenshot(`${ad}.png`, {
    fullPage: secenek.tamSayfa ?? true,
    animations: 'disabled',
    caret: 'hide',
    mask: secenek.maske ?? [],
    // Varsayılan sıkı: piksel toleransı yok (yalnızca Playwright'ın piksel başına renk eşiği). Oran toleransı
    // (ör. %1) tam sayfada binlerce pikseli affeder ve küçük kaymaları kaçırır; gerekiyorsa piksel sayısıyla verilir.
    maxDiffPixels: secenek.izinliPiksel ?? Number(process.env.GORSEL_IZINLI_PIKSEL ?? 0),
  });
}
