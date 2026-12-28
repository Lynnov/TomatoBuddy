#!/usr/bin/env bash
set -euo pipefail
archive="${1:?provide the macOS zip}"
root="$(mktemp -d)/寿喜 Mac"
mkdir -p "$root"
ditto -x -k "$archive" "$root"
app="$root/TomatoBuddy.app"
plist="$app/Contents/Info.plist"
exe=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist")
binary="$app/Contents/MacOS/$exe"
test -x "$binary"
test "$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$plist")" = 13.0
sw_vers
uname -m
lipo -archs "$binary"
lipo "$binary" -verify_arch arm64 x86_64
python3 "$(dirname "$0")/check-macos-linkage.py" "$binary"
codesign --verify --deep --strict --all-architectures --verbose=2 "$app"
otool -arch all -L "$binary"
shasum -a 256 "$archive"
swift -swift-version 5 "$(dirname "$0")/check-macos-window.swift" "$app" || {
  echo 'Launch failed. Trying the bundled executable directly for diagnostics.'
  RUST_BACKTRACE=1 "$binary" &
  pid=$!
  sleep 6
  if kill -0 "$pid" 2>/dev/null; then kill "$pid"; fi
  wait "$pid" || true
  exit 1
}

# The native screenshot above checks the app itself. Independently report
# which renderer can paint the very same web build in this machine's WebKit.
if [[ "${GITHUB_ACTIONS:-}" == true && -f dist/index.html ]]; then
  python3 -m http.server 59684 --bind 127.0.0.1 --directory dist &
  server=$!
  trap 'kill "$server" || true' EXIT
  swift -swift-version 5 "$(dirname "$0")/check-macos-webview.swift"
fi
