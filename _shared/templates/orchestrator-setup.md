# Orkestratör kurulumu — kurulum öncesi kontrol listesi (iç ağ, Jira + GitLab)

Varsayılan kurulum: test ortamı, GitLab ve Jira müşterinin iç ağında; Nöbetçi o ağdaki self-hosted GitLab runner'da
olayla başlayan bir CI işi olarak çalışır. Ayrı ve sürekli açık bir Nöbetçi sunucusu yoktur.
Şablonlar: `orchestrator-gitlab-ci.yml` (hub işi + hedef repo tetik blokları), `orchestrator-jira-automation.md`.

Kurulumdan önce dört madde müşteriyle netleşir; herhangi biri "hayır" ise kurulum o madde çözülene kadar bekler.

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
  `NOBETCI_PUSH_TOKEN` (yalnızca hub'a yazma), `TARGET_REPO_TOKEN` (hedef repoyu yalnızca okuma), test kullanıcıları.
  Hedef projede yalnızca `NOBETCI_TRIGGER_TOKEN`.

## Kurulum sonrası ilk doğrulama

1. Hub'da elle trigger: `NOBETCI_EVENT=plan`, gerçek bir ticket. Beklenen: `nobetci/<TICKET>` dalı, `pending.md`
   (Onay 1). `/nobetci:orchestrator`'ün `claude -p` içinde açıldığı burada görülür.
2. Jira'da aynı ticket'ı "Ready for QA"ya al → Automation audit log'u ve hub pipeline'ı.
3. Taslak olmayan bir MR'a push → koşusu olmayan ticket için iş Claude'u başlatmadan biter.
