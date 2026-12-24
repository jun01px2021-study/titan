#!/usr/bin/env bash
# TF2 inside Wine on a Mac (#578), with the released launcher and a real Wine:
# puts a Steam with TF2's folder layout in a bottle, starts the launcher, and
# uses its menu bar icon to play and to join a server. The bottle's steam.exe
# is a small program that writes down what it was asked, so this shows what a
# player's Steam would get. TF2 itself is not here and nobody signs in.
# Changes this machine: for a throwaway runner only.
#
#   scripts/ci/launcher-mac-bottle.sh <folder for the pictures and logs>
set -euo pipefail

out=$1
mkdir -p "$out"
work=$(mktemp -d)
feed=https://downloads.titan.tf/launcher/latest-mac.json
wine_url=https://github.com/Gcenx/macOS_Wine_builds/releases/download/11.23/wine-devel-11.23-macos-x64.tar.xz
wine_hash=65b8b5c9a3efce2c9048e3f1210d2e16800266fd641b4ed608a74332fad23a40
# Documentation addresses (RFC 5737): no server answers there.
server=203.0.113.10:27015
export WINEPREFIX="$HOME/.wine" WINEDEBUG=-all
steam="$WINEPREFIX/drive_c/Program Files (x86)/Steam"
game="$steam/steamapps/common/Team Fortress 2"
asked="$WINEPREFIX/drive_c/asked.txt"
logs="$HOME/Library/Logs/tf.titan.desktop"

finish() {
  screencapture -x "$out/last-screen.png" || true
  cp "$logs"/*.log "$out/" 2>/dev/null || true
  pkill -x titan-desktop || true
}
trap finish EXIT

curl -fsSL "$wine_url" -o "$work/wine.tar.xz"
echo "$wine_hash  $work/wine.tar.xz" | shasum -a 256 -c -
tar -xJf "$work/wine.tar.xz" -C /Applications
export PATH="/Applications/Wine Devel.app/Contents/Resources/wine/bin:$PATH"
echo "Wine: $(wine --version)"
wineboot --init
cat > "$work/steam.c" <<'C'
#include <stdio.h>
int main(int argc, char **argv) {
  FILE *file = fopen("C:\\asked.txt", "a");
  if (!file) return 1;
  for (int i = 1; i < argc; i++) fprintf(file, "%s%s", argv[i], i + 1 < argc ? " " : "\n");
  return fclose(file);
}
C
mkdir -p "$game/tf/custom"
x86_64-w64-mingw32-gcc "$work/steam.c" -o "$steam/steam.exe"
echo '"GameInfo" { game "Team Fortress 2" FileSystem { SteamAppId 440 } }' > "$game/tf/gameinfo.txt"
echo '"AppState" { "appid" "440" "name" "Team Fortress 2" "StateFlags" "4" "installdir" "Team Fortress 2" }' > "$steam/steamapps/appmanifest_440.acf"
echo '"libraryfolders" { "0" { "path" "C:\\Program Files (x86)\\Steam" "apps" { "440" "1" } } }' > "$steam/steamapps/libraryfolders.vdf"

app_url=$(curl -fsS "$feed" | jq -r '.platforms["darwin-aarch64"].url')
case $app_url in https://downloads.titan.tf/*) ;; *) echo "unexpected address $app_url"; exit 1 ;; esac
curl -fsS "$app_url" | tar -xz -C /Applications
version=$(plutil -extract CFBundleShortVersionString raw "/Applications/Titan Launcher.app/Contents/Info.plist")
echo "::notice::Titan Launcher $version on macOS $(sw_vers -productVersion)"
config="$HOME/Library/Application Support/tf.titan.desktop"
mkdir -p "$config"
echo "{\"favorites\":[{\"address\":\"$server\",\"name\":\"Test server\"}]}" > "$config/settings.json"
open "/Applications/Titan Launcher.app"
sleep 25
screencapture -x "$out/1-window.png"

# Right-clicks the icon in the menu bar, which opens its menu, and picks a line
# of it by the first word of each name. A real click and real keys: the icon
# answers no accessibility action. Keeps a picture of the open menu.
pick() {
  osascript -l JavaScript - "$@" <<'S'
ObjC.import("CoreGraphics");
const RIGHT_ARROW = 124;
const RETURN = 36;
function run([picture, ...words]) {
  const events = Application("System Events");
  const bar = events.processes.byName("titan-desktop").menuBars[1];
  const [x, y] = bar.menuBarItems[0].position();
  const [width, height] = bar.menuBarItems[0].size();
  const at = $.CGPointMake(x + width / 2, y + height / 2);
  for (const type of [$.kCGEventRightMouseDown, $.kCGEventRightMouseUp]) {
    const click = $.CGEventCreateMouseEvent(null, type, at, $.kCGMouseButtonRight);
    $.CGEventPost($.kCGHIDEventTap, click);
    delay(0.2);
  }
  delay(2);
  words.forEach((word, index) => {
    if (index > 0) {
      events.keyCode(RIGHT_ARROW);
      delay(1);
    }
    events.keystroke(word);
    delay(1);
  });
  const shell = Application.currentApplication();
  shell.includeStandardAdditions = true;
  shell.doShellScript(`screencapture -x '${picture}'`);
  events.keyCode(RETURN);
}
S
}

# Waits until steam.exe has been asked for something with these words.
expect() {
  for _ in $(seq 30); do
    if grep -qF -- "$1" "$asked" 2>/dev/null; then
      echo "steam.exe was asked: $(grep -F -- "$1" "$asked" | tail -1)"
      return
    fi
    sleep 1
  done
  echo "::error::steam.exe was never asked for $1"
  exit 1
}

pick "$out/2-menu.png" Play
expect "440"
screencapture -x "$out/3-play.png"
pick "$out/4-menu.png" Quick Test
expect "$server"
screencapture -x "$out/5-connect.png"
echo "::notice::the launcher found TF2 in the Wine bottle, started it and joined a server through that bottle's Steam"
