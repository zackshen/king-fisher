#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> 1/2 Building React frontend bundle..."
npm run build --prefix "$ROOT_DIR/frontend"

echo "==> 2/2 Cross-compiling Windows x86_64 single binary (king-fisher.exe)..."
CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc \
AR_x86_64_pc_windows_gnu=x86_64-w64-mingw32-ar \
cargo build --release --target x86_64-pc-windows-gnu --manifest-path "$ROOT_DIR/backend/Cargo.toml"

mkdir -p "$ROOT_DIR/dist"
cp "$ROOT_DIR/backend/target/x86_64-pc-windows-gnu/release/king-fisher.exe" "$ROOT_DIR/dist/king-fisher.exe"

echo ""
echo "Done! Windows single binary ready at:"
echo "  $ROOT_DIR/dist/king-fisher.exe"
ls -lh "$ROOT_DIR/dist/king-fisher.exe"
