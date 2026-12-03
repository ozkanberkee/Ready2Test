# Naming — code language

All code Nöbetçi ships or generates is English: Gherkin scenarios, identifiers (functions, variables, types), file and
folder names, JSON/YAML keys, CLI commands and flags, log and error messages. Prose written for people (SKILL.md and
policy documents, plans and reports shown to the user, chat) stays in the user's language (Turkish today).

This table is the source of truth for the 0.27.0 rename. Hubs created before 0.27.0 are migrated with
`node _shared/tools/migrate-hub.mjs <hub>` (renames run folders, files and keys; idempotent).

## Skills and commands

| Before | After |
|---|---|
| skill `orkestrator`, `/nobetci:orkestrator` | `orchestrator`, `/nobetci:orchestrator` |
| `devam <koşu>` / `durum <koşu>` | `resume <run>` / `status <run>` (Turkish words still accepted in chat) |
| `--olay plan\|deploy\|commit`, `--basiz <ticket>`, `dal: <dal>`, `(proje: <ad>)` | `--event plan\|deploy\|commit`, `--headless <ticket>`, `branch: <branch>`, `(project: <name>)` |

## Files and folders

| Before | After |
|---|---|
| `_shared/orkestrasyon/` · `politika.md` · `sozlesme.md` · `fiyatlar.json` | `_shared/orchestration/` · `policy.md` · `contract.md` · `prices.json` |
| `_shared/bilgi-tabani-guncelligi.md` | `_shared/kb-freshness.md` |
| `_shared/schemas/gorev.schema.json` · `sonuc.schema.json` | `task.schema.json` · `result.schema.json` |
| `_shared/templates/gorsel.ts` · `performans.ts` | `visual.ts` · `performance.ts` |
| `_shared/templates/orkestrator-*.{yml,md}` · `orkestrator-kurulum.md` | `orchestrator-*` · `orchestrator-setup.md` |
| tools `kosu-durumu` · `kirik-siniflandir` · `hub-denetim` · `izlenebilirlik` | `run-state` · `classify-failures` · `hub-check` · `traceability` |
| tools `gherkin-anahtar` · `locator-profili` · `maliyet-hesapla` · `surum` · `projects-dogrula.py` | `gherkin-keys` · `locator-profile` · `cost` · `version` · `validate-projects.py` |
| `evals/puanla.mjs` | `evals/score.mjs` |
| hub `kosular/<koşu>/` | `runs/<run>/` |
| `durum.json` · `kararlar.jsonl` · `onaylar.jsonl` · `bekleyen.md` · `rapor.md` | `state.json` · `decisions.jsonl` · `approvals.jsonl` · `pending.md` · `report.md` |
| `gorevler/NN-<worker>.json` · `sonuclar/NN-<worker>.json` · `kiriklar.json` | `tasks/` · `results/` · `failures.json` |
| `<test_dir>/bilinen-hatalar.json` | `<test_dir>/known-bugs.json` |
| CI output `nobetci-cikti.json` | `nobetci-output.json` |

## Run state

| Before | After |
|---|---|
| `alindi` · `hazirlik` · `bekliyor` · `plan` · `onay-bekliyor` · `uygulama` | `received` · `preparing` · `waiting` · `planning` · `awaiting-approval` · `applying` |
| `triyaj` · `insan-karari` · `rapor` · `yayin-onayi` · `kapandi` · `durduruldu` | `triage` · `human-decision` · `reporting` · `awaiting-publish` · `closed` · `stopped` |
| rule ids `K1`–`K18` | `R1`–`R18` |
| approval stages `onay1` · `onay2` · `onarim` · `kb-yenile` · `manuel` · `bug` · `karantina` · `yayin` | `approval1` · `approval2` · `repair` · `kb-refresh` · `manual` · `bug` · `quarantine` · `publish` |
| channels `oturum` · `jira` · `github`; approver `insan:<ad>` | `session` · `jira` · `github`; `human:<name>` |
| decision `karar`/`onay`/`red` | `approve` / `reject` |
| task modes `plan` · `uygula` | `plan` · `apply` |
| result states `tamam` · `onay-bekliyor` · `insan-gerek` · `basarisiz` … | `done` · `awaiting-approval` · `needs-human` · `failed` … |
| feedback `ortam-uyumsuz` · `oneri` · `kb-eski` · `on-kosul-eksik` · `kanit-yetersiz` · `kapsam-belirsiz` · `butce` | `env-mismatch` · `suggestion` · `kb-stale` · `missing-precondition` · `weak-evidence` · `unclear-scope` · `budget` |
| failure classes `kurulum` · `etkilesim` · `ortam` · `bilinmiyor` | `setup` · `interaction` · `environment` · `unknown` |

## Run-state CLI

`ac` · `gecis` · `karar` · `onay` · `onay-dogrula` · `gorev` · `sonuc` · `harcama` · `say` · `goster` →
`open` · `transition` · `decide` · `approve` · `check-approval` · `task` · `result` · `spend` · `count` · `show`.
Flags: `--neden` → `--reason`, `--konu` → `--subject`, `--asama` → `--stage`, `--karar` → `--decision`,
`--veren` → `--by`, `--kanal` → `--channel`, `--not` → `--note`, `--isci` → `--worker`, `--girdi` → `--input`,
`--onayli-plan` → `--approved-plan`, `--duzeltme-turu` → `--fix-rounds`, `--sure-dk` → `--minutes`, `--butce` → `--budget`,
`--proje` → `--project`, `--gorev` → `--task`.

## Records (JSON keys)

Task: `kosu` · `gorev` · `isci` · `mod` · `girdi` · `limitler` · `sonuc_yolu` · `onayli_plan` → `run` · `task` · `worker` ·
`mode` · `input` · `limits` · `result_path` · `approved_plan`.
Result: `durum` · `ozet` · `ciktilar` · `geri_bildirim` · `sorular` · `harcanan` → `status` · `summary` · `outputs` ·
`feedback` · `questions` · `spent`. Feedback item: `tur` · `detay` · `kaynak` → `type` · `detail` · `source`.
Decision: `zaman` · `kural` · `karar` · `secim` · `gerekce` · `veren` · `kanit` → `time` · `rule` · `decision` ·
`choice` · `rationale` · `by` · `evidence`. Approval: `konu` · `asama` · `ozet` · `kanal` · `not` → `subject` · `stage`
· `digest` · `channel` · `note`. Budget: `sure_dk` · `token` · `isci_cagrisi` · `usd` → `minutes` · `tokens` ·
`worker_calls` · `usd`.

## projects.yaml

`orkestrasyon` → `orchestration` { `tetik` → `triggers`, `plan_olayi` → `plan_event`, `plan_durumu` → `plan_status`,
`gorev_kaynagi` → `task_source`, `onay_kanali` → `approval_channel`, `onaylayicilar` → `approvers`,
`manuel_kosucu` → `manual_runner`, `butce` → `budget` }. Non-functional: `gorsel` → `visual`, `performans` →
`performance` { `sayfa_ms` → `page_ms` }. `scenario_language` stays and defaults to `en`.

## CI variables

`NOBETCI_OLAY` · `NOBETCI_DAL` · `NOBETCI_PROJE` → `NOBETCI_EVENT` · `NOBETCI_BRANCH` · `NOBETCI_PROJECT`
(`NOBETCI_TICKET` unchanged). `HEDEF_REPO` · `HEDEF_DIZIN` · `HEDEF_REPO_KULLANICI` · `HEDEF_REPO_TOKEN` →
`TARGET_REPO` · `TARGET_DIR` · `TARGET_REPO_USER` · `TARGET_REPO_TOKEN`. Internal: `KOSU` · `ATLA` · `BASLADI` →
`RUN` · `SKIP` · `STARTED`.

## Hub files and test code

| Before | After |
|---|---|
| `a11y-istisnalar.json` { `seçici` · `gerekçe` · `onaylayan` · `tarih` } | `a11y-exceptions.json` { `selector` · `reason` · `approved_by` · `date` } |
| `kb-kapsam-disi.json`; value prefix `hedefte-test:` | `kb-out-of-scope.json`; `tested-in-target:` |
| `known-bugs` items { `anahtar` · `baslik` · `kapsam` · `belirti` · `kanit` } | { `key` · `title` · `scope` · `symptom` · `evidence` } |
| `@kb:` transition key `yasak:` | `illegal:` |
| tags `@gorsel` · `@performans` | `@visual` · `@performance` |
| `knowledge/.meta.json` `kaynakCommit` · `kaynakDal` · `uretildi` · `kapsam` · `domainler` · `domainIdKurali` · `kirliCalismaAgaci`; values `tam` · `kismi:` | `sourceCommit` · `sourceBranch` · `generated` · `scope` · `domains` · `domainIdRule` · `dirtyWorkTree`; `full` · `partial:` |
| support `gorselKarsilastir` · `sureOlc` · `sayfaYuklemeSuresi` · `erisilebilirlikDenetle` | `compareScreenshot` · `measureDuration` · `pageLoadTime` · `checkAccessibility` |
| env `GORSEL_IZINLI_PIKSEL` · `PERF_TEKRAR` · `A11Y_ESIK` | `VISUAL_MAX_DIFF_PIXELS` · `PERF_REPEAT` · `A11Y_THRESHOLD` |
| scripts `test:gorsel` · `test:performans` · `schemas:kontrol`; `sweep -- --uygula` · `--yassiz` | `test:visual` · `test:performance` · `schemas:check`; `sweep -- --apply` · `--no-age` |
| `openapi-zod` `--siki` · `--kontrol`; exports `yanitSemalari` · `yanitSemasi` | `--strict` · `--check`; `responseSchemas` · `responseSchema` |
| locator justification `// yapısal: <neden>` | `// structural: <reason>` |

## Tools, board and evals

- `traceability.mjs --kapsam-disi` → `--out-of-scope`; output `kapsama.json` → `coverage.json` with
  `summary { total · covered · outOfScope · testedInTarget · open }`, `scopes`, `items { scenarios · status
  (covered | out-of-scope | open) · heading · reason }`, `orphanTags`, `extraOutOfScope`.
- `classify-failures.mjs --bilinen` → `--known`; failure field `bilinenHata` → `knownBug`; heal eligibility
  `aday` · `kanit` · `hayir` · `dur` → `candidate` · `evidence` · `no` · `stop`.
- `render-board.mjs --bilinen` → `--known`, default `--lang en`; config `knownBugs`.
- `cost.mjs --fiyatlar` → `--prices`; fields `input` · `output` · `cache_write_5m` · `cache_write_1h` · `cache_read`.
- `evals/score.mjs` flags `--sonuc` · `--anahtar` · `--kosu` · `--gecmis` → `--results` · `--key` · `--run` · `--history`;
  answer-key keys `hatalar` · `yanlisAlarmlar` → `bugs` · `falseAlarms`.

Old flags and keys listed here are still read for one minor release; new output is always English.
