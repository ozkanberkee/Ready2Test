#!/usr/bin/env node
/**
 * Hub denetimi — bir test hub'ını ai-qa-skills standartlarına göre statik olarak tarar (hiçbir şeyi değiştirmez,
 * test koşmaz, ağa çıkmaz). hub-audit skill'i bunu çalıştırır, yargı gerektiren kontrolleri kendisi ekler.
 *
 *   node hub-denetim.mjs <hub> [--json rapor.json] [--karantina-gun 14]
 *
 * Çıkış kodu: 0 hata yok, 1 en az bir "hata" seviyesinde bulgu, 2 kullanım hatası.
 * Bağımlılık yok (Node 20+). projects.yaml'ın yalnızca bu araç için gereken alt kümesi okunur; tam şema doğrulaması
 * için tools/projects-dogrula.py kullanılır.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GHERKIN } from './gherkin-anahtar.mjs';
import { YAPISAL_BUTCE, locatorProfili } from './locator-profili.mjs';

const arg = process.argv.slice(2);
const hub = arg[0] && !arg[0].startsWith('--') ? resolve(arg[0]) : null;
const opt = (n, d) => (arg.indexOf(n) >= 0 ? arg[arg.indexOf(n) + 1] : d);
if (!hub || !existsSync(join(hub, 'projects.yaml'))) {
  console.error('Kullanım: node hub-denetim.mjs <hub> [--json rapor.json] [--karantina-gun 14]  (hub kökünde projects.yaml olmalı)');
  process.exit(2);
}
const KARANTINA_GUN = Number(opt('--karantina-gun', 14));
const SKILLS = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const bulgular = [];
const karantinaSatirlari = [];
/** seviye: hata | uyari | bilgi */
const bulgu = (seviye, kural, mesaj, yer = '', oneri = '') => bulgular.push({ seviye, kural, mesaj, yer, oneri });

const oku = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const dosyalar = (kok, uzanti) => {
  if (!existsSync(kok)) return [];
  return readdirSync(kok).flatMap((ad) => {
    const p = join(kok, ad);
    if (['node_modules', '.features-gen', 'test-results', 'playwright-report', 'reports', '.auth', '.git'].includes(ad)) return [];
    return statSync(p).isDirectory() ? dosyalar(p, uzanti) : uzanti.some((u) => p.endsWith(u)) ? [p] : [];
  });
};
const rel = (p) => relative(hub, p).split('\\').join('/');

// ---------- projects.yaml (basit okuma) ----------
function projeleriOku(metin) {
  const projeler = [];
  let surum = null;
  let cur = null;
  for (const satir of metin.split('\n')) {
    const s = satir.replace(/\s+#.*$/, '');
    let m;
    if ((m = s.match(/^ai_qa_skills_version:\s*["']?([\d.]+)/))) surum = m[1];
    if ((m = s.match(/^\s*-\s+name:\s*(.+)$/))) {
      cur = { name: m[1].trim() };
      projeler.push(cur);
    } else if (cur && (m = s.match(/^\s{2,}([a-z_]+):\s*(.+)$/))) {
      cur[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return { projeler, surum };
}
const { projeler, surum: hubSurum } = projeleriOku(oku(join(hub, 'projects.yaml')));
const skillSurum = existsSync(join(SKILLS, 'VERSION')) ? oku(join(SKILLS, 'VERSION')).trim() : null;

if (!oku(join(hub, 'projects.yaml')).includes('yaml-language-server: $schema=')) {
  bulgu('bilgi', 'scaffold-bootstrap: projects.yaml şeması', 'projects.yaml şema başlığı yok; editör alanları doğrulamıyor', 'projects.yaml',
    'İlk satıra: # yaml-language-server: $schema=<Ready2Test>/_shared/schemas/projects.schema.json');
}
const kar = (a, b) => a.split('.').map(Number).reduce((r, x, i) => r || x - (b.split('.').map(Number)[i] ?? 0), 0);
if (!hubSurum) {
  bulgu('uyari', 'scaffold-bootstrap: Sürüm yükseltme', 'ai_qa_skills_version yok — hub 0.7.0 öncesi kurulmuş', 'projects.yaml',
    'CHANGELOG.md\'deki tüm "Hub\'a etkisi" maddelerini kontrol et, sonra sürümü yaz');
} else if (skillSurum && kar(hubSurum, skillSurum) < 0) {
  bulgu('uyari', 'scaffold-bootstrap: Sürüm yükseltme', `Hub ${hubSurum} sürümüyle kurulmuş, skill'ler ${skillSurum}`, 'projects.yaml',
    `CHANGELOG.md'de ${hubSurum} sonrası "Hub'a etkisi" maddelerini uygula`);
}

// .env değerleri (yalnızca karşılaştırma için; asla yazdırılmaz)
function envDegerleri(klasor) {
  const p = join(klasor, '.env');
  if (!existsSync(p)) return [];
  return oku(p).split('\n')
    .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/))
    .filter(Boolean)
    .map(([, k, v]) => [k, v.trim().replace(/^["']|["']$/g, '')])
    .filter(([, v]) => v.length >= 6 && !/^https?:\/\/(localhost|127\.)/.test(v) && !/^(true|false|\d+)$/.test(v))
    // Gizli sayılan: adı kimlik bilgisi/bağlantı çağrıştıran ya da değeri e-posta olan. Diğerleri (konteyner adı, kanal
    // kodu) ortama özel ama gizli değildir; proje adıyla aynı olabildikleri için yalnızca bilgi düzeyinde raporlanır.
    .map(([k, v]) => [k, v, /PASS|PWD|SECRET|TOKEN|KEY|CREDENTIAL|AUTH|EMAIL|USER|LOGIN|DSN|DATABASE_URL|DB_URL|EXEC/i.test(k) || /@.+\./.test(v)]);
}

/** Değer metinde ayrı bir parça olarak geçiyor mu (daha uzun bir kelimenin içinde değil)? */
function degerGeciyor(metin, v) {
  const kac = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${kac}($|[^\\p{L}\\p{N}_])`, 'u').test(metin);
}

// ---------- proje başına ----------
for (const p of projeler) {
  const td = p.test_dir ? join(hub, p.test_dir) : null;
  if (!td || !existsSync(td)) {
    bulgu('hata', 'projects.yaml', `${p.name}: test_dir bulunamadı (${p.test_dir ?? 'tanımsız'})`, 'projects.yaml');
    continue;
  }
  const on = `${p.name}: `;
  const features = dosyalar(join(td, 'features'), ['.feature']);
  const steps = dosyalar(join(td, 'steps'), ['.ts', '.js']);
  const kod = dosyalar(td, ['.ts', '.js', '.mjs']);

  // Bir kod dosyası başka bir dosyadan (yorum satırı dışında) import ediliyor ya da package.json script'inde geçiyor mu?
  const kodMetinleri = kod.map((k) => [k, oku(k)]);
  const paket = existsSync(join(td, 'package.json')) ? oku(join(td, 'package.json')) : '';
  const dosyaKullaniliyor = (k) => {
    const ad = k.split(/[\\/]/).pop().replace(/\.[cm]?[tj]s$/, '');
    const re = new RegExp(`['"\`][^'"\`]*[\\\\/]${ad}(\\.[cm]?[tj]s)?['"\`]`);
    return paket.includes(`${ad}.`) || kodMetinleri.some(([k2, m]) => k2 !== k &&
      m.split('\n').some((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && re.test(l)));
  };

  // KB domain id'leri
  let kbDomainler = null;
  if (p.local_path && existsSync(join(p.local_path, 'knowledge', 'domains'))) {
    kbDomainler = new Set(readdirSync(join(p.local_path, 'knowledge', 'domains')).filter((d) =>
      statSync(join(p.local_path, 'knowledge', 'domains', d)).isDirectory()));
  }

  // --- feature dosyaları: etiketler, karantina, bloklu, kimlik bilgisi
  const kullanilanAdimlar = [];
  const bugEtiketleri = [];
  const envler = envDegerleri(td);
  // Gherkin anahtar sözcükleri: İngilizce + Türkçe (`# language: tr`) — tam liste gherkin-anahtar.mjs'de.
  const GH = GHERKIN;
  for (const f of features) {
    const satirlar = oku(f).split('\n');
    let featureEtiketleri = [];
    let bekleyen = [];
    let outlineAdimlari = [];
    let tabloBaslik = null;
    satirlar.forEach((satir, i) => {
      const t = satir.trim();
      if (t.startsWith('@')) {
        bekleyen.push(...t.split(/\s+/).filter((x) => x.startsWith('@')));
        return;
      }
      if (GH.feature.test(t)) {
        featureEtiketleri = bekleyen;
        bekleyen = [];
        return;
      }
      if (GH.senaryo.test(t)) {
        const et = [...featureEtiketleri, ...bekleyen];
        const yer = `${rel(f)}:${i + 1}`;
        for (const zorunlu of ['@domain:', '@layer:', '@risk:']) {
          if (!et.some((x) => x.startsWith(zorunlu))) {
            bulgu('hata', 'test-standards §9', `Zorunlu etiket eksik: ${zorunlu}…`, yer, 'Senaryonun etiket satırına ekle');
          }
        }
        const dom = et.find((x) => x.startsWith('@domain:'));
        if (dom && kbDomainler && !kbDomainler.has(dom.slice(8))) {
          bulgu('hata', 'test-standards §9', `@domain değeri bilgi tabanında yok: ${dom.slice(8)} (KB: ${[...kbDomainler].join(', ')})`, yer,
            'Etiketi KB domain id\'siyle birebir aynı yaz');
        }
        if (et.includes('@blocked')) {
          bulgu('uyari', 'test-board: Bloklu', '@blocked sebepsiz; panoda "belirtilmedi" görünür', yer, '@blocked:<sebep> biçimini kullan');
        }
        if (et.includes('@quarantine')) karantinaSatirlari.push({ f, satir: i + 1, yer });
        for (const b of et.filter((x) => x.startsWith('@bug:'))) bugEtiketleri.push({ anahtar: b.slice(5), yer });
        bekleyen = [];
        outlineAdimlari = [];
        tabloBaslik = null;
        return;
      }
      if (GH.adim.test(t)) {
        const metin = t.replace(GH.adim, '');
        kullanilanAdimlar.push({ metin, yer: `${rel(f)}:${i + 1}` });
        if (metin.includes('<')) outlineAdimlari.push(metin);
        return;
      }
      // Scenario Outline: <parametre>li adımları her Examples satırıyla aç (adımın tamamı tablodan gelebilir).
      if (GH.ornekler.test(t)) {
        tabloBaslik = null;
        return;
      }
      if (t.startsWith('|') && outlineAdimlari.length) {
        const hucreler = t.split('|').slice(1, -1).map((h) => h.trim());
        if (!tabloBaslik) {
          tabloBaslik = hucreler;
        } else {
          for (const adim of outlineAdimlari) {
            kullanilanAdimlar.push({
              metin: adim.replace(/<([^>]+)>/g, (m, ad) => (tabloBaslik.includes(ad) ? hucreler[tabloBaslik.indexOf(ad)] : m)),
              yer: `${rel(f)}:${i + 1}`,
            });
          }
        }
        return;
      }
      if (t && !t.startsWith('#')) bekleyen = t.startsWith('@') ? bekleyen : [];
    });
    // kimlik bilgisi (değer yazdırılmaz, yalnızca değişken adı)
    const metin = oku(f);
    for (const [k, v, gizli] of envler) {
      if (gizli && degerGeciyor(metin, v)) {
        bulgu('hata', 'test-standards §3 (kimlik bilgisi)', '.env gizli değerleri feature dosyasında geçiyor', `${rel(f)} (${k})`,
          'Senaryoda rol/hesap anahtarı yaz, değeri step içinde ortamdan çöz');
      }
    }
  }

  // --- bilinen hatalar kaydı (test-standards §10.1): @bug anahtarları kayıtla tutarlı mı?
  const kayitYolu = join(td, 'bilinen-hatalar.json');
  if (existsSync(kayitYolu)) {
    let kayit = [];
    try { kayit = JSON.parse(oku(kayitYolu)); } catch { bulgu('hata', 'test-standards §10.1', 'bilinen-hatalar.json okunamadı (geçersiz JSON)', rel(kayitYolu)); }
    const anahtarlar = new Set(kayit.map((k) => k.anahtar));
    for (const b of bugEtiketleri.filter((x) => !anahtarlar.has(x.anahtar))) {
      bulgu('uyari', 'test-standards §10.1', `@bug:${b.anahtar} bilinen-hatalar.json'da yok`, b.yer, 'Kaydı ekle ya da dış izleyici anahtarıysa sorun yok');
    }
    for (const k of kayit) {
      if (k.kapsam === 'senaryo' && !bugEtiketleri.some((b) => b.anahtar === k.anahtar)) {
        bulgu('bilgi', 'test-standards §10.1', `${k.anahtar} senaryo kapsamlı ama hiçbir senaryoda @bug:${k.anahtar} yok (hata düzeldiyse kaydı kaldır)`, rel(kayitYolu));
      }
      if (k.kapsam === 'suite') {
        try { new RegExp(k.belirti ?? ''); } catch { bulgu('hata', 'test-standards §10.1', `${k.anahtar}: belirti geçerli bir düzenli ifade değil`, rel(kayitYolu)); }
        if (!k.belirti) bulgu('uyari', 'test-standards §10.1', `${k.anahtar}: suite kapsamlı kayıtta belirti yok; kırıklar eşlenemez`, rel(kayitYolu));
      }
    }
  }

  // --- OpenAPI'den üretilen şemalar (test-standards §4.8): var mı, spesifikasyonun güncel hâlinden mi üretilmiş?
  if (p.openapi) {
    const specYol = p.openapi.startsWith('hub:') ? join(hub, p.openapi.slice(4)) : join(p.local_path ?? '', p.openapi);
    const gen = join(td, 'lib', 'schemas', 'openapi.gen.ts');
    if (!existsSync(specYol)) {
      bulgu('hata', 'test-standards §4.8', `openapi spesifikasyonu bulunamadı: ${p.openapi}`, 'projects.yaml', 'Yolu düzelt (local_path\'e göre ya da hub: önekiyle)');
    } else if (!existsSync(gen)) {
      bulgu('uyari', 'test-standards §4.8', 'openapi tanımlı ama lib/schemas/openapi.gen.ts yok; yanıt şemaları elle mi yazılıyor?', p.test_dir, 'npm run schemas');
    } else {
      // Üretici ham spesifikasyon metninin sha256 özetini başlığa yazar (JSON ve YAML için aynı).
      const ozet = createHash('sha256').update(oku(specYol)).digest('hex').slice(0, 16);
      const dosyadaki = oku(gen).match(/sha256\): (\w+)/)?.[1];
      if (dosyadaki !== ozet) {
        bulgu('uyari', 'test-standards §4.8', `openapi.gen.ts spesifikasyonun başka bir hâlinden üretilmiş (dosyada ${dosyadaki ?? 'özet yok'}, güncel ${ozet})`, rel(gen),
          'npm run schemas; diff\'i plan taslağına "şema değişikliği" olarak koy');
      }
    }
    if (!/"schemas:kontrol"/.test(paket)) bulgu('bilgi', 'scaffold-bootstrap: API iskeleti', 'package.json\'da schemas:kontrol yok; CI sapmayı yakalamaz', p.test_dir, 'Script\'i ekle, CI\'da testten önce koştur');
  }

  // --- locator profili (test-standards §5.2): stil sınıfı yasak, yapısal seçici gerekçeli ve bütçeli
  const profil = locatorProfili(kodMetinleri.filter(([k]) => /[\\/](lib|steps)[\\/]/.test(k)).map(([k, m]) => [rel(k), m]));
  if (profil.toplam) {
    for (const yer of profil.stil) {
      bulgu('uyari', 'test-standards §5.2', 'Locator görünüm (stil) sınıfına bağlı', yer, 'Role/label/metin ya da anlamlı bir öznitelik kullan; yoksa @blocked:stabil-locator-yok');
    }
    const y = profil.sayim.yapisal;
    const oran = Math.round((y / profil.toplam) * 100);
    const ozet = Object.entries(profil.sayim).map(([k, v]) => `${k} ${v}`).join(', ');
    bulgu(oran > YAPISAL_BUTCE ? 'uyari' : 'bilgi', 'test-standards §5.2', `Locator profili: ${ozet} (yapısal %${oran}, bütçe %${YAPISAL_BUTCE})`, p.test_dir,
      oran > YAPISAL_BUTCE ? 'Yapısal seçicileri role/label/metne çevir; kalanlara "// yapısal: <neden>" yaz' : undefined);
    if (profil.gerekcesizYapisal.length) {
      bulgu('bilgi', 'test-standards §5.2', `Gerekçesiz yapısal seçici (${profil.gerekcesizYapisal.length})`, profil.gerekcesizYapisal.slice(0, 5).join(', '),
        'Satırın üstüne ya da sonuna "// yapısal: <neden>" yaz');
    }
  }

  // --- step tanımları: kopya ve kullanılmayan
  const tanimlar = [];
  for (const s of steps) {
    const metin = oku(s);
    const re = /\b(Given|When|Then|Step)\(\s*(['"`])((?:\\.|(?!\2).)*)\2/g;
    let m;
    while ((m = re.exec(metin))) {
      tanimlar.push({ desen: m[3].replace(/\\(['"`\\])/g, '$1'), yer: `${rel(s)}:${metin.slice(0, m.index).split('\n').length}` });
    }
  }
  const gorulen = new Map();
  for (const t of tanimlar) {
    if (gorulen.has(t.desen)) {
      bulgu('hata', 'test-plan-approval D (kopya step)', `Aynı step iki kez tanımlı: "${t.desen}"`, `${t.yer} ve ${gorulen.get(t.desen)}`,
        'Birini sil; paylaşılanlar steps/common.steps.ts\'te');
    } else gorulen.set(t.desen, t.yer);
  }
  const desenRe = (d) => new RegExp('^' + d
    .replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '{' || c === '}' ? c : '\\' + c))
    .replace(/\{string\}/g, '"[^"]*"')
    .replace(/\{int\}/g, '-?\\d+')
    .replace(/\{float\}/g, '-?\\d+(?:\\.\\d+)?')
    .replace(/\{word\}/g, '\\S+')
    .replace(/\{\}/g, '.*')
    .replace(/\\\(([^)]*)\\\)/g, '(?:$1)?') + '$');
  for (const t of tanimlar) {
    let re;
    try { re = desenRe(t.desen); } catch { continue; }
    const kullanim = kullanilanAdimlar.filter((a) => re.test(a.metin.replace(/<[^>]+>/g, '"x"')) || re.test(a.metin));
    if (!kullanim.length && !t.desen.includes('<')) {
      bulgu('bilgi', 'kod bakımı', `Hiçbir senaryoda kullanılmayan step: "${t.desen}"`, t.yer, 'Gerçekten gereksizse sil');
    }
  }

  // --- kod: yasak kalıplar, ortam sıfırlaması, secret
  for (const k of kod) {
    const metin = oku(k);
    const ad = rel(k);
    const satirNo = (idx) => metin.slice(0, idx).split('\n').length;
    const ara = (re, seviye, kural, mesaj, oneri) => {
      let m;
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
      while ((m = g.exec(metin))) bulgu(seviye, kural, mesaj, `${ad}:${satirNo(m.index)}`, oneri);
    };
    ara(/waitForTimeout\(|setTimeout\(\s*r\s*,/, 'hata', 'test-standards §5.3 / §4.13', 'Sabit bekleme', 'expect(locator) ya da expect.poll kullan');
    ara(/\btest\.only\(|\.only\(/, 'hata', 'test-standards §12', 'test.only commit edilmiş', 'Kaldır');
    ara(/xpath=|\/\/\*\[|locator\(\s*['"]\/\//, 'hata', 'test-standards §5.2', 'XPath locator', 'Role/label/test-id ya da stabil CSS');
    if (!/sweep\.ts$/.test(k)) { // temizleyici yalnızca kendi önekli kayıtlarını siler; sıfırlama değildir
      const kullaniliyor = /playwright\.config/.test(k) || dosyaKullaniliyor(k);
      ara(/npm run seed|db:seed|migrate:fresh|doctrine:fixtures:load|FLUSHALL|TRUNCATE\s+TABLE/i,
        kullaniliyor ? 'hata' : 'bilgi', 'test-standards §7 kural 8',
        kullaniliyor ? 'Ortamın tamamını sıfırlayan komut' : 'Hiçbir yerden çağrılmayan dosyada ortam sıfırlama komutu (ölü kod)',
        kullaniliyor ? 'Senaryolar kendi verisini kurup silsin; istisna yalnızca test_env_exclusive' : 'Dosyayı kaldır ya da yanlışlıkla geri bağlanmasın diye açıkça işaretle');
    }
    if (/playwright\.config/.test(k) && /globalSetup[^\n]*seed/i.test(metin)) {
      bulgu('hata', 'test-standards §7 kural 8', 'globalSetup ortamı seed ediyor', ad, 'seed\'i globalSetup\'tan çıkar');
    }
    if (/steps[\\/]/.test(ad)) {
      ara(/(['"`])https?:\/\/[^'"`]+\1|(['"`])\/api\//, 'hata', 'test-standards §4.13', 'Step içinde URL', 'Route servis/page object\'te durur');
      ara(/\bpage\.goto\(/, 'uyari', 'test-standards §5.4', 'Step içinde page.goto', 'Page object metodu kullan');
      ara(/\bnew [A-Z]\w*(Service|Client)\(/, 'hata', 'test-standards §4.6', 'Step içinde servis örnekleme', 'Fixture parametresi olarak al');
    }
    for (const [kAdi, v, gizli] of envler) {
      if (!degerGeciyor(metin, v)) continue;
      if (gizli) bulgu('hata', 'test-standards §4.11', '.env gizli değerleri kodda geçiyor', `${ad} (${kAdi})`, 'Değeri env.ts üzerinden oku');
      else bulgu('bilgi', 'test-standards §4.11', 'Ortama özel .env değeri kodda sabit', `${ad} (${kAdi})`, 'Env ile ezilebilir varsayılan olarak tanımla (§7.2 kural 4)');
    }
  }

  // --- scaffold parçaları
  const var_ = (p_) => existsSync(join(td, p_));
  const cfg = var_('playwright.config.ts') ? oku(join(td, 'playwright.config.ts')) : '';
  const eslint = var_('eslint.config.mjs') ? oku(join(td, 'eslint.config.mjs')) : '';
  if (!var_('lib/support/preflight.ts')) bulgu('uyari', 'test-standards §7.2', 'Ortam ön kontrolü (preflight) yok', p.test_dir, 'templates/preflight.ui.ts');
  if (!var_('lib/support/sweep.ts')) bulgu('uyari', 'test-standards §7 kural 9', 'Kalan veri temizleyici (sweep) yok', p.test_dir, 'templates/sweep.ts');
  if (!eslint) bulgu('uyari', 'test-standards §12', 'ESLint yapılandırması yok', p.test_dir, 'templates/eslint.config.mjs');
  else if (!/steps\/\*\*\/\*\.ts/.test(eslint) || !/no-restricted-syntax/.test(eslint)) {
    bulgu('uyari', 'test-standards §12', 'ESLint step katmanı kuralları yok (şablon eski)', `${p.test_dir}/eslint.config.mjs`, 'templates/eslint.config.mjs ile güncelle');
  }
  // §14 erişilebilirlik: a11y açıksa senaryo olmalı; istisnalar seçicili ve gerekçeli olmalı
  if (p.a11y && !features.some((f) => /@a11y/.test(oku(f)))) {
    bulgu('uyari', 'test-standards §14', 'a11y açık ama hiç @a11y senaryosu yok', `${p.test_dir}/features`, 'Ekran başına @a11y senaryosu ekle');
  }
  // §15: görsel testte oran toleransı küçük kaymaları kaçırır; §15/§16 senaryoları varsayılan koşuya girmemeli
  for (const [k] of kodMetinleri.filter(([, m]) => /maxDiffPixelRatio:/.test(m))) {
    bulgu('uyari', 'test-standards §15', 'Görsel karşılaştırmada oran toleransı (maxDiffPixelRatio)', rel(k), 'Sıkı varsayılan ya da gerekçeli maxDiffPixels kullan');
  }
  if (cfg && features.some((f) => /@(gorsel|performans)/.test(oku(f))) && !/@gorsel|@performans/.test(cfg)) {
    bulgu('uyari', 'test-standards §15–16', '@gorsel/@performans senaryoları varsayılan koşudan ayrılmamış', `${p.test_dir}/playwright.config.ts`, 'Ayrı proje + grepInvert');
  }
  const a11yIst = join(td, 'a11y-istisnalar.json');
  if (existsSync(a11yIst)) {
    let ist = {};
    try { ist = JSON.parse(oku(a11yIst)); } catch { bulgu('hata', 'test-standards §14', 'a11y-istisnalar.json okunamadı', `${p.test_dir}/a11y-istisnalar.json`, 'JSON düzelt'); }
    for (const [kural, v] of Object.entries(ist)) {
      if (!v?.['seçici'] || !v?.['gerekçe'] || !v?.onaylayan) {
        bulgu('hata', 'test-standards §14', `a11y istisnası eksik (seçici/gerekçe/onaylayan): ${kural}`, `${p.test_dir}/a11y-istisnalar.json`, 'Kuralı tümden kapatan istisna kabul edilmez');
      }
    }
    if (Object.keys(ist).length) bulgu('bilgi', 'test-standards §14', `a11y istisnası: ${Object.keys(ist).length}`, `${p.test_dir}/a11y-istisnalar.json`, 'Periyodik olarak gözden geçir');
  }
  if (cfg && !/BRANCH_ONLY_TICKETS/.test(cfg) && features.some((f) => /@ticket:/.test(oku(f)))) {
    bulgu('bilgi', 'scaffold-bootstrap: birleşmemiş dallar', 'BRANCH_ONLY_TICKETS kalıbı yok', `${p.test_dir}/playwright.config.ts`,
      'Birleşmemiş dalların senaryoları main koşularında kırmızı yanabilir');
  }
  // Gerekçe: `workers: 1` satırında ya da üstündeki 8 satırda (proje bloğunun başı) bir yorum
  const cfgSatir = cfg.split('\n');
  const gerekcesizWorkers = cfgSatir.some((l, i) => /workers:\s*1\b/.test(l) &&
    !cfgSatir.slice(Math.max(0, i - 8), i + 1).some((x) => /\/\/|\/\*|\*\s/.test(x)));
  if (cfg && gerekcesizWorkers) {
    bulgu('uyari', 'test-standards §7 kural 8', 'workers: 1 gerekçesiz', `${p.test_dir}/playwright.config.ts`, 'Gerekçeyi yorum olarak yaz');
  }
  const gi = existsSync(join(td, '.gitignore')) ? oku(join(td, '.gitignore')) : (existsSync(join(hub, '.gitignore')) ? oku(join(hub, '.gitignore')) : '');
  for (const g of ['.env', '.auth', 'reports', 'test-results', 'playwright-report', '.features-gen']) {
    if (!gi.split('\n').some((l) => l.trim().replace(/\/$/, '') === g || l.trim() === g + '*' || l.trim() === `${g}/`)) {
      bulgu(g === '.env' || g === '.auth' ? 'hata' : 'uyari', 'scaffold-bootstrap: CI/CD', `.gitignore'da ${g} yok`, p.test_dir, 'Ekle');
    }
  }
}

// ---------- CI tanımı (hub düzeyi) ----------
{
  const wfKok = join(hub, '.github', 'workflows');
  const ciDosyalari = [
    ...(existsSync(join(hub, '.gitlab-ci.yml')) ? ['.gitlab-ci.yml'] : []),
    ...(existsSync(wfKok) ? readdirSync(wfKok).filter((d) => /\.ya?ml$/.test(d)).map((d) => `.github/workflows/${d}`) : []),
  ];
  if (!ciDosyalari.length) {
    bulgu('bilgi', 'scaffold-bootstrap: CI/CD', 'CI tanımı yok (yalnızca yerelde koşuyor)', '.', 'templates/gitlab-ci.yml ya da templates/github-actions.yml');
  } else {
    const ci = ciDosyalari.map((d) => oku(join(hub, d))).join('\n');
    if (!/npm run doctor/.test(ci)) bulgu('uyari', 'test-standards §7.2', 'CI testten önce ön kontrol (doctor) koşmuyor', ciDosyalari.join(', '), 'Şablondaki doctor işini ekle');
    if (!/npm run sweep/.test(ci)) bulgu('uyari', 'test-standards §7 kural 9', 'CI test sonrası sweep (kuru) koşmuyor', ciDosyalari.join(', '), 'Şablondaki sweep işini ekle');
  }
}

// ---------- karantina süresi (hub git reposuysa) ----------
for (const q of karantinaSatirlari) {
  let gun = null;
  try {
    const cikti = execFileSync('git', ['-C', hub, 'blame', '-L', `${Math.max(1, q.satir - 3)},${q.satir}`, '--porcelain', '--', relative(hub, q.f)],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const zamanlar = [...cikti.matchAll(/^author-time (\d+)/gm)].map((m) => Number(m[1]));
    if (zamanlar.length) gun = Math.floor((Date.now() / 1000 - Math.min(...zamanlar)) / 86400);
  } catch { /* git deposu değil */ }
  if (gun === null) bulgu('bilgi', 'test-standards §11', 'Karantinada senaryo (süresi bilinmiyor: hub git deposu değil)', q.yer, 'Sebep notunu ve sahibini kontrol et');
  else if (gun > KARANTINA_GUN) bulgu('uyari', 'test-standards §11', `${gun} gündür karantinada`, q.yer, 'Kök sebebi çöz ya da senaryonun hâlâ gerekli olup olmadığına karar ver');
  else bulgu('bilgi', 'test-standards §11', `Karantinada (${gun} gün)`, q.yer, '');
}

// ---------- rapor ----------
// Aynı (seviye, kural, mesaj) bulguları tek satırda topla: her senaryo için ayrı satır gürültüdür.
const sira = { hata: 0, uyari: 1, bilgi: 2 };
const gruplar = new Map();
for (const b of bulgular) {
  const k = `${b.seviye}|${b.kural}|${b.mesaj}`;
  if (!gruplar.has(k)) gruplar.set(k, { ...b, yerler: [] });
  if (b.yer) gruplar.get(k).yerler.push(b.yer);
}
const ozet = [...gruplar.values()].sort((a, b) =>
  sira[a.seviye] - sira[b.seviye] || b.yerler.length - a.yerler.length || a.kural.localeCompare(b.kural));
const say = { hata: 0, uyari: 0, bilgi: 0 };
ozet.forEach((b) => { say[b.seviye] += 1; });
const isaret = { hata: '✗', uyari: '!', bilgi: 'i' };
console.log(`Hub denetimi: ${hub}`);
console.log(`Projeler: ${projeler.map((p) => p.name).join(', ')} · hub sürümü: ${hubSurum ?? 'bilinmiyor'} · skill sürümü: ${skillSurum ?? '?'}`);
console.log(`Sonuç: ${say.hata} hata, ${say.uyari} uyarı, ${say.bilgi} bilgi (farklı bulgu; toplam ${bulgular.length} yer)\n`);
for (const b of ozet) {
  const yer = b.yerler.length > 3 ? `${b.yerler.slice(0, 3).join(', ')} … (+${b.yerler.length - 3} yer)` : b.yerler.join(', ');
  console.log(`${isaret[b.seviye]} [${b.kural}] ${b.mesaj}${b.yerler.length > 1 ? ` — ${b.yerler.length} yerde` : ''}` +
    `${yer ? `\n    ${yer}` : ''}${b.oneri ? `\n    → ${b.oneri}` : ''}`);
}
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ hub, hubSurum, skillSurum, say, bulgular: ozet }, null, 2));
process.exit(say.hata ? 1 : 0);
