/**
 * ŞABLON — Ready2Test/_shared/templates/sweep.ts → <hub>/<test_dir>/lib/support/sweep.ts
 * Kalan test verisi temizleyici (test-standards §7 kural 9). `npm run sweep` → yalnızca listeler (kuru çalıştırma);
 * `npm run sweep -- --uygula` → siler.
 *
 * Neden: senaryolar kendi kayıtlarını teardown'da siler, ama koşu yarıda kesilirse (CI zaman aşımı, Ctrl+C, çöken
 * worker) teardown çalışmaz ve `test-<runId>-…` önekli kayıtlar ortamda kalır. Ortamın tamamını sıfırlamak yasak
 * olduğu için (kural 8) artıklar yalnızca bu hub'ın önekiyle ve yaş sınırıyla bulunup silinir.
 *
 * Güvenlik:
 *  - Yalnızca HUB.onek ile eşleşen kayıtlar aday olur; başka hiçbir kayda dokunulmaz.
 *  - HUB.enAzYasDakika'dan genç kayıtlar atlanır (şu an koşan başka bir koşunun verisi olabilir).
 *    Oluşturma zamanı bilinmeyen kayıt yalnızca `--yassiz` verilirse aday olur.
 *  - Ortam adı ya da adresi "prod" içeriyorsa hiçbir şey yapılmaz.
 *  - Sonuç reports/sweep.json'a yazılır (kayıt kimlikleri ve etiketleri; secret yok).
 *
 * Hub'a özel kısım yalnızca HUB.temizleyiciler'dir: her kayıt türü (sipariş, ürün, müşteri…) için hub'ın mevcut
 * servis / test-db yardımcılarıyla bir `bul` ve bir `sil` yazılır. Silme sırası entities.md ilişkilerinin TERSİdir
 * (önce sipariş, sonra ürün, en son müşteri) — liste bu sırayla yazılır.
 */
import fs from 'node:fs';
import path from 'node:path';

export type Kayit = {
  /** Silme çağrısının kullanacağı kimlik (id, IBAN, …). */
  kimlik: string;
  /** Önekin arandığı insan-okunur alan (başlık, SKU, e-posta, externalRef …). */
  etiket: string;
  olusturma?: Date;
};

export type Temizleyici = {
  ad: string;
  bul(): Promise<Kayit[]>;
  sil(kayit: Kayit): Promise<void>;
};

const HUB = {
  /** test-standards §4.7: unique alanlar `test-${runId}-${nanoid(8)}` biçiminde üretilir. */
  onek: /^test-/i, // büyük harf zorunlu alanlar (SKU) için TEST-… de eşleşir
  enAzYasDakika: 120,
  /** Silme sırasıyla: bağımlı kayıtlar önce. Örnek:
   *  { ad: 'sipariş', bul: () => testDb.siparisler(), sil: (k) => testDb.siparisSil(k.kimlik) }, */
  temizleyiciler: [] as Temizleyici[],
};

function prodMu(): boolean {
  const ad = process.env.TEST_ENV ?? 'test';
  const adres = process.env.API_BASE_URL ?? process.env.TEST_ENV_BASE_URL ?? '';
  return /prod/i.test(ad) || /prod/i.test(adres);
}

export async function sweep(
  arg: string[] = process.argv.slice(2),
  temizleyiciler: Temizleyici[] = HUB.temizleyiciler,
): Promise<number> {
  const uygula = arg.includes('--uygula');
  const yassiz = arg.includes('--yassiz');
  if (prodMu()) {
    console.error('Ortam prod görünüyor — sweep çalıştırılmadı.');
    return 2;
  }
  const sinir = Date.now() - HUB.enAzYasDakika * 60_000;
  const rapor: { at: string; uygula: boolean; turler: Record<string, { aday: number; silinen: number; hata: string[] }> } =
    { at: new Date().toISOString(), uygula, turler: {} };

  for (const t of temizleyiciler) {
    const adaylar = (await t.bul()).filter((k) =>
      HUB.onek.test(k.etiket) && (k.olusturma ? k.olusturma.getTime() < sinir : yassiz));
    const sonuc = { aday: adaylar.length, silinen: 0, hata: [] as string[] };
    for (const k of adaylar) {
      console.log(`${uygula ? 'sil' : 'aday'}  ${t.ad}  ${k.kimlik}  ${k.etiket}`);
      if (!uygula) continue;
      try {
        await t.sil(k);
        sonuc.silinen++;
      } catch (e) {
        sonuc.hata.push(`${k.kimlik}: ${(e as Error).message.split('\n')[0]}`);
      }
    }
    rapor.turler[t.ad] = sonuc;
  }

  const out = path.resolve(process.cwd(), 'reports');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'sweep.json'), JSON.stringify(rapor, null, 2));
  const toplam = Object.values(rapor.turler).reduce((a, s) => a + s.aday, 0);
  console.log(uygula
    ? `\n${toplam} aday, ${Object.values(rapor.turler).reduce((a, s) => a + s.silinen, 0)} silindi (reports/sweep.json).`
    : `\n${toplam} aday bulundu. Silmek için: npm run sweep -- --uygula`);
  return Object.values(rapor.turler).some((s) => s.hata.length) ? 1 : 0;
}

// `npx tsx lib/support/sweep.ts` ya da package.json: "sweep": "tsx lib/support/sweep.ts"
if (process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join('support', 'sweep.ts'))) {
  sweep().then((kod) => process.exit(kod));
}
