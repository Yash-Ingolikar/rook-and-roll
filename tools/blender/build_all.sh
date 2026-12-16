#!/usr/bin/env bash
# Build every Warriors-set model and write optimised GLBs for the game.
#   QPACKS=/path/to/unpacked/packs tools/blender/build_all.sh
# Needs Blender 4.x (with python3-numpy for the glTF exporter) and Node.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../apps/web/public/sets/warriors"
tmp="$(mktemp -d)"
mkdir -p "$out"
for piece in cannon soldier archer queen king knight horse; do
  echo "== $piece"
  blender -b -P "$here/$piece.py" -- "$tmp/$piece.glb" > "$tmp/$piece.log" 2>&1 || { tail -20 "$tmp/$piece.log"; exit 1; }
  # --palette/--flatten off keep material names (the game recolours by name) and bone attachments
  npx -y @gltf-transform/cli@4 optimize "$tmp/$piece.glb" "$out/$piece.glb" \
    --texture-compress webp --texture-size 512 --compress meshopt \
    --simplify false --flatten false --palette false --join false > /dev/null
  ls -la "$out/$piece.glb"
done
rm -rf "$tmp"
