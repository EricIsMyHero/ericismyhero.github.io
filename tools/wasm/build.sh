#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Page and search buffers live on the heap.
RUSTFLAGS="-C link-arg=-zstack-size=65536" cargo build --workspace --locked --release --target wasm32-unknown-unknown --target-dir target
mode=${1:-}
publish() {
  artifact=target/wasm32-unknown-unknown/release/$1.wasm
  if [ "$mode" = --check ]; then
    cmp "$artifact" "$2"
  else
    install -m 644 "$artifact" "$2"
  fi
}
publish pdf_layout ../../scripts/pdf-layout.wasm
publish pdf_layout ../../ai-vercel/lib/pdf-layout.wasm
publish search ../../scripts/search.wasm
publish particles ../../scripts/particles.wasm
