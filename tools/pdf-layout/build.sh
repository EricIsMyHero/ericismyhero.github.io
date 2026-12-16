#!/bin/sh
set -eu
cd "$(dirname "$0")"
# The module uses heap-backed page buffers and needs little stack space.
cargo rustc --locked --release --target wasm32-unknown-unknown --target-dir target -- -C link-arg=-zstack-size=65536
artifact=target/wasm32-unknown-unknown/release/pdf_layout.wasm
public=../../scripts/pdf-layout.wasm
if [ "${1:-}" = --check ]; then
  cmp "$artifact" "$public"
else
  cp "$artifact" "$public"
fi
