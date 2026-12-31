#!/usr/bin/env bash
# the found models: textures to size and webp, simplified where asked, meshopt. usage: pack_finds.sh <folder of finds_*_raw.glb> <tmp folder>
set -e; D=$1; T=$2; G="npx gltf-transform"
one() { local n=$1 size=$2 ratio=$3; $G resize "$D/finds_${n}_raw.glb" "$T/$n.1.glb" --width $4 --height $size >/dev/null; $G webp "$T/$n.1.glb" "$T/$n.2.glb" --quality 82 >/dev/null; $G weld "$T/$n.2.glb" "$T/$n.3.glb" >/dev/null; if [ "$ratio" != 1 ]; then $G simplify "$T/$n.3.glb" "$T/$n.4.glb" --ratio $ratio --error 0.02 >/dev/null; else cp "$T/$n.3.glb" "$T/$n.4.glb"; fi; $G meshopt "$T/$n.4.glb" "public/models/find_$n.glb" --level high | tail -1; }
one mill 1536 1 3072 & one well 1024 1 1024 & one tree 2048 1 2048 & one moth 512 0.05 512 & wait
