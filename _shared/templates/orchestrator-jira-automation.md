# ŞABLON — Jira Automation kuralı: "Ready for QA" → Nöbetçi plan olayı

Jira + GitLab kurulumunda planı başlatan olay budur (`policy.md` → "Tetikleyiciler", `plan_event: jira`).
Kural hub'ın GitLab pipeline'ını trigger API'siyle başlatır; hub tarafı `orchestrator-gitlab-ci.yml`'dir.
Sunucu gerekmez: çağrıyı Jira yapar, işi GitLab runner'ı koşar.

## Ön koşullar

1. Hub → Settings → CI/CD → **Pipeline trigger tokens** → "nobetci-jira" adıyla token oluştur.
   Bu token yalnızca hub'da pipeline başlatabilir; hedef repoya ve koda erişimi yoktur.
2. Hub → Settings → General → **Project ID**'yi not et.
3. Jira'dan GitLab adresine erişim: Jira Cloud ise GitLab internetten erişilebilir olmalı (ya da Jira'nın çıkış
   IP'leri izinli olmalı). GitLab yalnızca iç ağdaysa çağrıyı iç ağdaki bir aracı (ör. küçük bir webhook alıcısı)
   yapmalıdır; bu durumda sunucu ihtiyacı yalnızca o aracıdır.

## Kural (Project settings → Automation → Create rule)

| Alan | Değer |
|---|---|
| **Trigger** | Issue transitioned → To status: `Ready for QA` (`projects.yaml` → `orchestration.plan_status`) |
| **Condition** (isteğe bağlı) | Issue type ∈ {Story, Task, Bug} · JQL ile hariç tutulacaklar (ör. `labels != no-qa`) |
| **Action** | Send web request |
| URL | `https://<gitlab>/api/v4/projects/<hub-proje-id>/trigger/pipeline` |
| Method | `POST` |
| Headers | `Content-Type: application/json` |
| Web request body | Custom data (aşağıda) |
| Delay execution | Kapalı · "Wait for response" açık (hata logda görünsün) |

```json
{
  "token": "<NOBETCI_TRIGGER_TOKEN>",
  "ref": "main",
  "variables": {
    "NOBETCI_EVENT": "plan",
    "NOBETCI_TICKET": "{{issue.key}}",
    "NOBETCI_PROJECT": "<projects.yaml → name>"
  }
}
```

Birden çok proje aynı Jira projesindeyse her biri için bir kural (ya da Component/label koşuluyla dallanma) ve
`NOBETCI_PROJECT` ona göre.

## Güvenlik

- Token kural gövdesinde durur ve **kuralı düzenleyebilen herkes görür**. Kural düzenleme yetkisini Jira
  yöneticileriyle sınırla; token sızarsa en fazla hub'da pipeline başlatılabilir — GitLab'da iptal edip yenisini koy.
- Kural yalnızca `plan` olayı gönderir. Onaylar bu kanaldan verilmez (uzak onay kanalı sonraki aşamada).

## Davranış

- Dal henüz yoksa ya da MR açılmamışsa orkestratör R3'te `waiting` der ve çıkar; MR'a sonraki push (`commit`
  olayı) koşuyu sürdürür.
- Ticket "Ready for QA"dan çıkıp tekrar girerse aynı koşu sürer (koşu adı ticket); yeni plan R18'e göre gerekir.
- Kural geçmişi: Automation → Audit log. Hub tarafı: CI/CD → Pipelines (kaynak: trigger).
