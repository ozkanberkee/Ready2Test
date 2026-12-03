#!/usr/bin/env bash
# Knowledge base refresh on a merge to the target repo's default branch (kb-freshness.md → "Birleşmede yenileme").
# Called by the hub CI job for NOBETCI_EVENT=merge (orchestrator-gitlab-ci.yml → nobetci-kb, GitHub → kb).
#
# 1. kb-drift.mjs on the target clone. Nothing stale → exit 0; Claude is not installed or started.
# 2. project-onboarding headless refresh on branch $KB_BRANCH of the target repo.
# 3. Commit knowledge/ (+ CLAUDE.md / AGENTS.md), force-push the branch, open the MR/PR (merging it is the approval).
#
# Environment:
#   TARGET_DIR (required)   clone of the target repo at the merged default-branch commit, remote "origin" with push rights
#   PROJECT (required)      projects.yaml → name
#   HUB_DIR                 hub checkout (default: .)  — hints from merged runs
#   NOBETCI_TOOLS           Nöbetçi checkout holding _shared/tools (default: this script's ../..)
#   KB_BRANCH               default nobetci/kb-refresh
#   PLATFORM                gitlab | github (MR/PR creation). Default gitlab.
#   CLAUDE_CODE_VERSION, NOBETCI_VERSION   used only when claude is not installed yet
#   KB_LANGUAGE             language of the knowledge base text (default Turkish)
#   DRY_RUN=1               measure and, if stale, print what would run; no Claude, no commit, no push
# Output files (in the current directory): kb-drift.json, kb-summary.md, nobetci-kb-output.json
set -euo pipefail

: "${TARGET_DIR:?TARGET_DIR is required}" "${PROJECT:?PROJECT is required}"
HUB_DIR="${HUB_DIR:-.}"
NOBETCI_TOOLS="${NOBETCI_TOOLS:-$(cd "$(dirname "$0")/../.." && pwd)}"
KB_BRANCH="${KB_BRANCH:-nobetci/kb-refresh}"
PLATFORM="${PLATFORM:-gitlab}"
KB_LANGUAGE="${KB_LANGUAGE:-Turkish}"
OUT="$(pwd)"
TARGET_ABS="$(cd "$TARGET_DIR" && pwd)"
HUB_ABS="$(cd "$HUB_DIR" && pwd)"

rm -f "$OUT/kb-drift.json"
node "$NOBETCI_TOOLS/_shared/tools/kb-drift.mjs" "$TARGET_ABS" --ref HEAD --hub "$HUB_ABS" --project "$PROJECT" --json "$OUT/kb-drift.json" || true
[ -s "$OUT/kb-drift.json" ] || { echo "kb-drift.mjs produced no result (is $TARGET_DIR a checked-out clone?)." >&2; exit 1; }
STATUS=$(node -e "console.log(require(process.argv[1]).status)" "$OUT/kb-drift.json")
case "$STATUS" in
  stale) ;;
  no-knowledge-base) echo "No knowledge/ in the target repo: run project-onboarding once by hand. Nothing to refresh."; exit 0 ;;
  unknown) echo "knowledge/.meta.json is missing: drift cannot be measured. Refresh by hand (project-onboarding --refresh)."; exit 0 ;;
  *) echo "Knowledge base is $STATUS: no refresh needed."; exit 0 ;;
esac

SHA=$(git -C "$TARGET_ABS" rev-parse --short HEAD)
DEFAULT=$(git -C "$TARGET_ABS" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's@^origin/@@' || true)
DEFAULT="${DEFAULT:-$(git -C "$TARGET_ABS" rev-parse --abbrev-ref HEAD)}"
PROMPT="/nobetci:project-onboarding $TARGET_ABS --refresh --headless --drift $OUT/kb-drift.json --summary $OUT/kb-summary.md (hub: $HUB_ABS, project: $PROJECT). Refresh only the stale scopes and unmapped files listed in kb-drift.json. Write the knowledge base in $KB_LANGUAGE; keep file names, ids and code references as they are. Do not run git commands that change anything."

if [ "${DRY_RUN:-}" = 1 ]; then
  echo "DRY_RUN: would refresh on branch $KB_BRANCH from $DEFAULT@$SHA and open an MR/PR. Prompt:"; echo "  $PROMPT"; exit 0
fi

if ! command -v claude >/dev/null; then
  npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION:?CLAUDE_CODE_VERSION is required to install Claude Code}"
  node "$(npm root -g)/@anthropic-ai/claude-code/install.cjs"
  claude plugin marketplace add "ozkanberkee/nobetci#v${NOBETCI_VERSION:?NOBETCI_VERSION is required}"
  claude plugin install nobetci@nobetci -y
fi

git -C "$TARGET_ABS" switch -q -C "$KB_BRANCH"
git -C "$TARGET_ABS" config user.name "nobetci-bot"
git -C "$TARGET_ABS" config user.email "nobetci-bot@noreply.invalid"

claude -p "$PROMPT" \
  --permission-mode acceptEdits --add-dir "$TARGET_ABS" --add-dir "$HUB_ABS" \
  --allowedTools "Read" "Write" "Edit" "Glob" "Grep" "Skill" \
    "Bash(node *)" "Bash(git -C *)" "Bash(git diff *)" "Bash(git log *)" "Bash(git show *)" "Bash(git rev-parse *)" \
    "Bash(git rev-list *)" "Bash(git ls-tree *)" "Bash(ls *)" "Bash(cat *)" \
  --max-turns 200 --output-format json > "$OUT/nobetci-kb-output.json"

git -C "$TARGET_ABS" add knowledge
for f in CLAUDE.md AGENTS.md; do [ -f "$TARGET_ABS/$f" ] && git -C "$TARGET_ABS" add "$f"; done
if git -C "$TARGET_ABS" diff --cached --quiet; then echo "The refresh changed nothing."; exit 0; fi
[ -s "$OUT/kb-summary.md" ] || echo "Refresh of the stale scopes in kb-drift.json (no summary was written)." > "$OUT/kb-summary.md"
TITLE="Bilgi tabanı yenilemesi ($DEFAULT @ $SHA)"
{ echo "$TITLE"; echo; cat "$OUT/kb-summary.md"; } > "$OUT/kb-commit-message.txt"
git -C "$TARGET_ABS" commit -q -F "$OUT/kb-commit-message.txt"

if [ "$PLATFORM" = github ]; then
  git -C "$TARGET_ABS" push -q -f origin "HEAD:refs/heads/$KB_BRANCH"
  if [ -z "$(cd "$TARGET_ABS" && gh pr list --head "$KB_BRANCH" --state open --json number --jq '.[0].number')" ]; then
    (cd "$TARGET_ABS" && gh pr create --base "$DEFAULT" --head "$KB_BRANCH" --title "$TITLE" --body-file "$OUT/kb-summary.md")
  else
    (cd "$TARGET_ABS" && gh pr edit "$KB_BRANCH" --title "$TITLE" --body-file "$OUT/kb-summary.md")
  fi
else
  # GitLab creates the MR on the first push and keeps it on later force-pushes; the commit message carries the summary.
  git -C "$TARGET_ABS" push -q -f origin "HEAD:refs/heads/$KB_BRANCH" \
    -o merge_request.create -o "merge_request.target=$DEFAULT" -o "merge_request.title=$TITLE" -o merge_request.remove_source_branch
fi
echo "Knowledge base refresh pushed to $KB_BRANCH; merging the MR/PR is the approval."
node -e "try{const d=require(process.argv[1]);console.log('Cost (API list price equivalent): $'+d.total_cost_usd+' · '+d.num_turns+' turns')}catch(e){}" "$OUT/nobetci-kb-output.json"
