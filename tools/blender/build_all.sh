#!/usr/bin/env bash
# Build every Warriors-set model and write optimised GLBs for the game.
#   QPACKS=/path/to/unpacked/packs tools/blender/build_all.sh
# Needs Blender 4.x (with python3-numpy for the glTF exporter) and Node.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../apps/web/public/sets/warriors"
tmp="$(mktemp -d)"
mkdir -p "$out/lite"
for piece in cannon soldier archer queen king knight horse; do
  echo "== $piece"
  blender -b -P "$here/$piece.py" -- "$tmp/$piece.glb" > "$tmp/$piece.log" 2>&1 || { tail -20 "$tmp/$piece.log"; exit 1; }
  # --palette/--flatten off keep material names (the game recolours by name) and bone attachments
  npx -y @gltf-transform/cli@4 optimize "$tmp/$piece.glb" "$tmp/$piece.opt.glb" \
    --texture-compress webp --texture-size 512 --compress meshopt \
    --simplify false --flatten false --palette false --join false --prune false > /dev/null
  # Fewer triangles so a full board (32 skinned warriors) stays smooth on phones. Swordsmen and
  # archers come 8 and 2 to a side, so they are slimmed hardest.
  case $piece in soldier|archer) ratio=0.25 err=0.01 ;; *) ratio=0.4 err=0.004 ;; esac
  npx -y @gltf-transform/cli@4 simplify "$tmp/$piece.opt.glb" "$tmp/$piece.s.glb" --ratio $ratio --error $err > /dev/null
  npx -y @gltf-transform/cli@4 meshopt "$tmp/$piece.s.glb" "$out/$piece.glb" > /dev/null
  # The lighter copy for phones (Low quality): fewer triangles, resampled clips, 256 px textures.
  case $piece in soldier|archer|knight) ratio=0.3 err=0.03 ;; *) ratio=0.45 err=0.01 ;; esac
  npx -y @gltf-transform/cli@4 simplify "$out/$piece.glb" "$tmp/$piece.l1.glb" --ratio $ratio --error $err > /dev/null
  npx -y @gltf-transform/cli@4 resample "$tmp/$piece.l1.glb" "$tmp/$piece.l2.glb" > /dev/null
  npx -y @gltf-transform/cli@4 resize "$tmp/$piece.l2.glb" "$tmp/$piece.l3.glb" --width 256 --height 256 > /dev/null
  npx -y @gltf-transform/cli@4 meshopt "$tmp/$piece.l3.glb" "$out/lite/$piece.glb" > /dev/null
  ls -la "$out/$piece.glb" "$out/lite/$piece.glb"
done
rm -rf "$tmp"
