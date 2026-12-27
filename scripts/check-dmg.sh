#!/bin/bash
# Inspect the actual packaged app, without opening it or allowing Finder to browse it.
set -euo pipefail
file=${1:?missing disk image}
version=${2:?missing version}
hdiutil verify "$file"
mount=$(mktemp -d)
cleanup() {
  hdiutil detach "$mount" -quiet || return 1
  rmdir "$mount"
}
hdiutil attach -quiet -readonly -nobrowse -noautoopen -mountpoint "$mount" "$file"
trap cleanup EXIT
app="$mount/Ashkeeper.app/Contents"
test -d "$app"
test ! -L "$mount/Ashkeeper.app"
test -s "$app/Resources/runtime/Engines.txt"
[[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Info.plist") == "$version" ]]
[[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist") == io.github.vuka951.ashkeeper ]]
bins=(ashkeeper ashkeeper-llama-server ashkeeper-whisper-cli ashkeeper-sd-cli)
if [[ ${3:-} == ace ]]; then bins+=(ashkeeper-ace-lm ashkeeper-ace-synth); fi
for bin in "${bins[@]}"; do
  test -f "$app/MacOS/$bin"
  test ! -L "$app/MacOS/$bin"
  test -x "$app/MacOS/$bin"
  lipo "$app/MacOS/$bin" -verify_arch arm64
done
echo "Verified Ashkeeper $version and ${#bins[@]} arm64 executables"
