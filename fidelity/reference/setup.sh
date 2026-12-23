#!/bin/zsh
# Clones the app at its newest release, builds it with the reference tests and makes one signed-in
# simulator per variant. Does only what is missing; delete .cache/app to move to a newer release.
set -euo pipefail

here="${0:A:h}"
cache="${here:h:h}/.cache"
app="${cache}/app"
products="${cache}/dd/Build/Products"
url=https://github.com/tigerduck-app/tigerduck-app.git
mkdir -p "${cache}/reference"

if [[ ! -d "${app}" ]]; then
  tag="$(git ls-remote --tags --refs --sort=-v:refname "${url}" 'v*' | sed -n '1s|.*refs/tags/||p')"
  git clone --depth 1 --branch "${tag}" --recurse-submodules --shallow-submodules "${url}" "${app}.new"
  mv "${app}.new" "${app}"
fi
tag="$(git -C "${app}" describe --tags --exact-match)"
print "${tag}" > "${cache}/reference/version"

test_file=SimulatorReferenceTests.swift
copy="${app}/swift/TigerDuckUITests/${test_file}"
built="${cache}/dd/built"
settings="${app}/swift/TigerDuck/Features/Settings/SettingsView.swift"
if [[ "$(cat "${built}" 2>/dev/null)" != "${tag}" ]] || ! cmp -s "${here}/${test_file}" "${copy}" || grep -q SettingsDeveloperSection "${settings}"; then
  print "building ${tag}"
  rm -f "${built}"
  cp "${here}/${test_file}" "${copy}"
  # The app that people have ends its settings without this section of a debug build.
  sed -i '' /SettingsDeveloperSection/d "${settings}"
  nice -n 15 xcodebuild build-for-testing -project "${app}/swift/TigerDuck.xcodeproj" -scheme TigerDuck \
    -destination 'generic/platform=iOS Simulator' ARCHS=arm64 -derivedDataPath "${cache}/dd" \
    -clonedSourcePackagesDirPath "${cache}/spm" -packageCachePath "${cache}/spm-cache" -jobs 6 \
    -skipMacroValidation -skipPackagePluginValidation COMPILER_INDEX_STORE_ENABLE=NO \
    > "${cache}/build.log" 2>&1 || { grep -E ': error: ' "${cache}/build.log" | sort -u; exit 1; }
  # XCTest otherwise records the screen all through a run.
  run=("${products}"/*.xctestrun)
  for key value in PreferredScreenCaptureFormat screenshots SystemAttachmentLifetime keepNever; do
    plutil -replace "TigerDuckUITests.${key}" -string "${value}" "${run[1]}"
  done
  print "${tag}" > "${built}"
fi

node "${here}/prepare.mjs"
print "ready: ${tag}"
