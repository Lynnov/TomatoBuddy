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
# Xcode 27 rejects two values after -verify_arch. Check both complete names
# from its -archs output, then inspect the actual slice headers and imports.
archs="$(lipo -archs "$binary")"
echo "Architectures: $archs"
read -r -a slices <<< "$archs"
case "${slices[*]}" in
  "arm64 x86_64"|"x86_64 arm64") ;;
  *) echo "Expected a Universal archive for arm64 and x86_64" >&2; exit 1 ;;
esac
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
