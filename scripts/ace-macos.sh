#!/bin/bash
# Optional Apple Silicon build. Run from the repository root before bundling.
set -euo pipefail
test "$(uname -sm)" = "Darwin arm64"
root="$PWD"
build=$(mktemp -d)
git clone --filter=blob:none https://github.com/ServeurpersoCom/acestep.cpp.git "$build/engine"
cd "$build/engine"
git checkout dea01b490beb0a58dfd6d4b8d37bfb8392236176
git submodule update --init --recursive
export SDKROOT=$(xcrun --show-sdk-path)
export CPLUS_INCLUDE_PATH="$SDKROOT/usr/include/c++/v1"
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DGGML_BLAS=ON -DBUILD_SHARED_LIBS=OFF -DGGML_METAL_EMBED_LIBRARY=ON
cmake --build build --target ace-synth ace-lm -j 3
mkdir -p "$root/src-tauri/runtime"
cp build/ace-lm "$root/src-tauri/runtime/ashkeeper-ace-lm-aarch64-apple-darwin"
cp build/ace-synth "$root/src-tauri/runtime/ashkeeper-ace-synth-aarch64-apple-darwin"
cat LICENSE ggml/LICENSE >"$root/src-tauri/runtime/ACE-Licenses.txt"
echo "Build directory: $build"
