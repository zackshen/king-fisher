#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> 1/2 Building React frontend bundle..."
npm run build --prefix "$ROOT_DIR/frontend"

echo "==> 2/2 Building single standalone Rust binary (with embedded frontend)..."
cargo build --release --manifest-path "$ROOT_DIR/backend/Cargo.toml"

mkdir -p "$ROOT_DIR/dist"
cp "$ROOT_DIR/backend/target/release/king-fisher" "$ROOT_DIR/dist/king-fisher"
chmod +x "$ROOT_DIR/dist/king-fisher"

echo ""
echo "Done! Single binary ready at:"
echo "  $ROOT_DIR/dist/king-fisher"
ls -lh "$ROOT_DIR/dist/king-fisher"
