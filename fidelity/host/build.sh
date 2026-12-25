#!/bin/sh
# Builds the app that shows the page on an Xcode simulator: build.sh <path of the .app to write>
set -eu
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
xcrun -sdk iphonesimulator swiftc -O -swift-version 5 -parse-as-library \
  -target arm64-apple-ios27.0-simulator "$here/Host.swift" -o "$1/Shoot"
cp "$here/Info.plist" "$1/Info.plist"
codesign --force --sign - "$1"
