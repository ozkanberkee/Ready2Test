#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_DIR="$HOME/.claude/skills"
mkdir -p "$SKILLS_DIR"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) WINDOWS=1 ;;
  *) WINDOWS=0 ;;
esac

is_link() {
  local dest="$1"
  if [ "$WINDOWS" = 1 ]; then
    MSYS_NO_PATHCONV=1 cmd /c fsutil reparsepoint query "$(cygpath -w "$dest")" >/dev/null 2>&1
  else
    [ -L "$dest" ]
  fi
}

remove_link() {
  local dest="$1"
  if [ "$WINDOWS" = 1 ]; then
    # rmdir removes only the junction, never the content of its target.
    MSYS_NO_PATHCONV=1 cmd /c rmdir "$(cygpath -w "$dest")" >/dev/null
  else
    rm "$dest"
  fi
}

# On Windows, Git Bash `ln -s` makes a copy by default; a directory junction (mklink /J), which needs no admin rights,
# is used instead.
link_skill() {
  local src="$1" dest="$2"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    # Only a link/junction is removed; stop if it is a real folder.
    if is_link "$dest"; then
      remove_link "$dest"
    else
      echo "ERROR: $dest is a real folder (not a link) — remove it by hand and run again." >&2
      return 1
    fi
  fi
  if [ "$WINDOWS" = 1 ]; then
    MSYS_NO_PATHCONV=1 cmd /c mklink /J "$(cygpath -w "$dest")" "$(cygpath -w "$src")" >/dev/null
  else
    ln -sfn "$src" "$dest"
  fi
}

# 0.27.0 renamed the skill orkestrator → orchestrator: drop the old link if it is one.
if { [ -e "$SKILLS_DIR/orkestrator" ] || [ -L "$SKILLS_DIR/orkestrator" ]; } && is_link "$SKILLS_DIR/orkestrator"; then
  remove_link "$SKILLS_DIR/orkestrator"
  echo "Removed the old link: $SKILLS_DIR/orkestrator"
fi

for skill in project-onboarding feature-test project-test hub-audit test-heal orchestrator plan-auditor _shared; do
  link_skill "$DIR/$skill" "$SKILLS_DIR/$skill"
done
echo "Installed: project-onboarding, feature-test, project-test, hub-audit, test-heal, orchestrator, plan-auditor, _shared → $SKILLS_DIR"
echo "Note: project-onboarding uses the Graphify skill when present; it is a separate open source project, installed separately."
