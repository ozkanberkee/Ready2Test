# Orkestratör kurulumu — kurulum öncesi kontrol listesi (iç ağ, Jira + GitLab)

Varsayılan kurulum: test ortamı, GitLab ve Jira müşterinin iç ağında; Nöbetçi o ağdaki self-hosted GitLab runner'da
olayla başlayan bir CI işi olarak çalışır. Ayrı ve sürekli açık bir Nöbetçi sunucusu yoktur.
Şablonlar: `orchestrator-gitlab-ci.yml` (hub işi + hedef repo tetik blokları), `orchestrator-jira-automation.md`.

Kurulumdan önce beş madde müşteriyle netleşir; herhangi biri "hayır" ise kurulum o madde çözülene kadar bekler.

## 1. Claude'a çıkış izni

Runner'ın internete çıkışı çoğu kurumda kapalıdır. Biri gerekir:

| Seçenek | Ne istenir |
|---|---|
| Anthropic API | `api.anthropic.com:443` için çıkış izni (doğrudan ya da proxy ile: runner'a `HTTPS_PROXY`, `NO_PROXY`) |
| AWS Bedrock | Müşterinin AWS hesabında Claude model erişimi; runner'dan Bedrock uç noktasına çıkış; `CLAUDE_CODE_USE_BEDROCK=1` |
| Google Vertex AI | Müşterinin GCP projesinde Claude erişimi; `CLAUDE_CODE_USE_VERTEX=1` |

Kurulum sırasında ayrıca: npm kayıt deposu (`@anthropic-ai/claude-code`, test bağımlılıkları) ve Nöbetçi plugin
deposu. Kapalıysa iç npm aynası ve plugin'in iç GitLab'a aynalanması (`claude plugin marketplace add <iç-adres>`).

## 2. Veri onayı (KVKK / bilgi güvenliği)

Claude'a giden içerik: hedef repodaki kod ve diff, bilgi tabanı, ticket metni, test çıktıları ve ekran
görüntüleri. Test verisi kişisel veri içermemelidir (test-standards §7: sentetik kullanıcılar).

- Müşterinin bilgi güvenliği biriminden yazılı onay; hangi kanalın (API / Bedrock / Vertex) onaylandığı.
- Veri müşterinin bulut hesabında kalmalıysa Bedrock ya da Vertex seçilir.
- Bu madde teknik kurulumdan uzun sürebilir: pilot görüşmesinin ilk haftasında başlatılır.

## 3. Jira → GitLab erişimi

| Jira | GitLab | Ne gerekir |
|---|---|---|
| Data Center (iç ağ) | Self-Managed (iç ağ) | Hiçbir şey; Jira Automation GitLab trigger API'sini doğrudan çağırır |
| Cloud | GitLab.com ya da internetten erişilen | Hiçbir şey |
| Cloud | Yalnızca iç ağ | Köprü: iç ağda Jira webhook'unu alıp trigger API'sini çağıran küçük bir alıcı (tek sunucu ihtiyacı budur) ya da Jira çıkış IP'lerine izin |

## 4. Runner makinesi

- Test ortamına (UI ve API adresleri, test veritabanı) ve GitLab'a erişen bir makine; Docker executor önerilir.
- Kaynak: 4 vCPU, 8 GB RAM, 40 GB disk (Playwright tarayıcıları + paralel koşu). Aynı anda birden çok ticket koşacaksa
  `concurrent` buna göre.
- Etiket (`tags`) şablondaki `<runner-tag>` ile aynı; runner yalnızca hub projesine atanır (protected).
- Gizli değerler hub'ın CI/CD değişkenlerinde (Masked + Protected): `ANTHROPIC_API_KEY` (ya da bulut kimliği),
  `NOBETCI_PUSH_TOKEN` (yalnızca hub'a yazma), `TARGET_REPO_TOKEN` (hedef repoyu yalnızca okuma),
  `TARGET_KB_PUSH_TOKEN` (yalnızca `nobetci-kb` işi kullanılacaksa; 5. madde), test kullanıcıları.
  Hedef projede yalnızca `NOBETCI_TRIGGER_TOKEN`.

## 5. Korumalı varsayılan dal ve proje token'ları

Nöbetçi'nin token'ları kişiye değil projeye bağlı olmalı ve yazabildiği yer dal kuralıyla sınırlanmalı. İkisi birlikte
"Nöbetçi `main`'e hiçbir zaman yazamaz" güvencesini verir; bu güvence şablondaki komutlara değil GitLab ayarına dayanır.

- **Varsayılan dal korumalı:** hedef repoda ve hub'da `main` (Settings → Repository → Protected branches) "Allowed to
  push: No one", "Allowed to merge: Developers + Maintainers" (ekibin kuralı). Nöbetçi'nin her yazısı bir daldır
  (`nobetci/<TICKET>` hub'da, `nobetci/kb-refresh` hedefte); `main`'e yalnızca insanın birleştirdiği MR ile girer.
- **Proje erişim token'ları** (Settings → Access tokens), kişisel token değil: sahibi ayrılınca ya da hesabı
  kapanınca CI durmaz, yetki tek projeyle sınırlı kalır. Rol: Developer (korumalı dala yazamaz). Kapsamlar:

  | Değişken | Proje | Kapsam | Ne yapar |
  |---|---|---|---|
  | `TARGET_REPO_TOKEN` | hedef | `read_repository` | Kodu ve dalları okur (`nobetci` işi) |
  | `TARGET_KB_PUSH_TOKEN` | hedef | `write_repository` | Yalnızca `nobetci/kb-refresh` dalını yazar, MR açar (`nobetci-kb` işi; isteğe bağlı) |
  | `NOBETCI_PUSH_TOKEN` | hub | `write_repository` | Koşu dallarını (`nobetci/<TICKET>`) yazar |

- **Süre:** token'lara bitiş tarihi verilir (en fazla bir yıl) ve yenileme tarihi müşterinin takvimine yazılır;
  süresi dolan token işi "authentication failed" ile kırmızı bitirir.
- GitLab.com ücretsiz planda proje token'ı yoktur. Orada `TARGET_REPO_TOKEN` yerine hub'ın CI job token'ı kullanılır
  (`orchestrator-gitlab-ci.yml` başındaki not); yazma gereken token'lar kısa süreli kişisel token olur. Bu yalnızca
  deneme kurulumları içindir; müşteri kurulumunda proje token'ı şarttır.

## Kurulum sonrası ilk doğrulama

1. Hub'da elle trigger: `NOBETCI_EVENT=plan`, gerçek bir ticket. Beklenen: `nobetci/<TICKET>` dalı, `pending.md`
   (Onay 1). `/nobetci:orchestrator`'ün `claude -p` içinde açıldığı burada görülür.
2. Jira'da aynı ticket'ı "Ready for QA"ya al → Automation audit log'u ve hub pipeline'ı.
3. Taslak olmayan bir MR'a push → koşusu olmayan ticket için iş Claude'u başlatmadan biter.
4. Test ortamı kapalıyken `NOBETCI_EVENT=deploy` → iş doctor adımında "Environment not ready" ile kırmızı biter,
   Claude başlamaz; artifact'te `reports/preflight.json` eksik olanı (yalnızca adlar) gösterir.
5. Hedef repoda `main`'e bir birleşme → `nobetci-kb` işi. Bilgi tabanı güncelse Claude başlamadan biter; bayatsa
   hedef repoda `nobetci/kb-refresh` MR'ı açılır. `main`'e doğrudan push denemesi korumalı dal kuralıyla reddedilir.
