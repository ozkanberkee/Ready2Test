#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_DIR="$HOME/.claude/skills"
mkdir -p "$SKILLS_DIR"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) WINDOWS=1 ;;
  *) WINDOWS=0 ;;
esac

# Windows'ta Git Bash `ln -s` varsayılan olarak kopya üretir; yönetici yetkisi gerektirmeyen
# directory junction (mklink /J) kullanılır.
link_skill() {
  local src="$1" dest="$2"
  if [ "$WINDOWS" = 1 ]; then
    local wsrc wdest
    wsrc="$(cygpath -w "$src")"
    wdest="$(cygpath -w "$dest")"
    if [ -e "$dest" ] || [ -L "$dest" ]; then
      # Yalnızca link/junction kaldırılır (rmdir hedefin içeriğine dokunmaz); gerçek klasör ise dur.
      if MSYS_NO_PATHCONV=1 cmd /c fsutil reparsepoint query "$wdest" >/dev/null 2>&1; then
        MSYS_NO_PATHCONV=1 cmd /c rmdir "$wdest" >/dev/null
      else
        echo "HATA: $dest gerçek bir klasör (link değil) — elle kaldırıp tekrar çalıştır." >&2
        return 1
      fi
    fi
    MSYS_NO_PATHCONV=1 cmd /c mklink /J "$wdest" "$wsrc" >/dev/null
  else
    if [ -e "$dest" ] && [ ! -L "$dest" ]; then
      echo "HATA: $dest gerçek bir klasör (symlink değil) — elle kaldırıp tekrar çalıştır." >&2
      return 1
    fi
    ln -sfn "$src" "$dest"
  fi
}

for skill in project-onboarding feature-test project-test hub-audit test-heal orkestrator _shared; do
  link_skill "$DIR/$skill" "$SKILLS_DIR/$skill"
done
echo "Kuruldu: project-onboarding, feature-test, project-test, hub-audit, test-heal, orkestrator, _shared → $SKILLS_DIR"
echo "Not: project-onboarding varsa Graphify skill'ini kullanır; o ayrı bir açık kaynak projedir ve ayrıca kurulur."
