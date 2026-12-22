#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Page and search buffers live on the heap.
export RUSTFLAGS="-C link-arg=-zstack-size=65536"
build() {
  cargo build --locked --release --target wasm32-unknown-unknown --target-dir target "$@"
}
build --workspace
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
publish search ../../scripts/search.wasm
publish particles ../../scripts/particles.wasm
publish simulation ../../scripts/simulation.wasm
publish study ../../scripts/study.wasm

# Keep server-only written exam detection out of the browser download.
build -p pdf-layout --features server
publish pdf_layout ../../ai-vercel/lib/pdf-layout.wasm
