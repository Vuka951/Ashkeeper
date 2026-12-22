#!/bin/bash
set -euo pipefail
dir="$HOME/Library/Application Support/io.github.vuka951.ashkeeper/studio/ace"
mkdir -p "$dir"
cd "$dir"
fetch_ace_weight(){
  if [ ! -e "$1" ]; then
    curl -fL --retry 2 -C - -o "$1.part" "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/666ac70204440867d8c01ba4b119cc79c95b370a/$1"
    echo "$2  $1.part" | shasum -a 256 -c -
    mv "$1.part" "$1"
  fi
  echo "$2  $1" | shasum -a 256 -c -
}
fetch_ace_weight vae-BF16.gguf 0599862ac5d15cd308e1d2e368373aea6c02e25ebd1737ad4a4562a0901b0ef8
fetch_ace_weight Qwen3-Embedding-0.6B-Q8_0.gguf 972f23255e46adfe744a0eb9a0039f3c63988f65753b0968d776e8b27168c321
fetch_ace_weight acestep-v15-turbo-Q4_K_M.gguf 55b4d8514850f3d0f82536f37e99673aaf48df802b5ae5b153eea32a2e2daa5e
fetch_ace_weight acestep-5Hz-lm-0.6B-Q8_0.gguf bdaf9e292d4470f31c19cafeaca1b74936a114667e3a85e5d33b65247e9908ec
