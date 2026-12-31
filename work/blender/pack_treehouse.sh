#!/usr/bin/env bash
# raw GLB from Blender → weld, quantise, meshopt → public/models. usage: work/blender/pack_treehouse.sh <folder of *_raw.glb> [ext room]
set -e; D=$1; shift; T=$(mktemp -d); for n in "${@:-ext room}"; do for m in $n; do npx gltf-transform weld "$D/treehouse_${m}_raw.glb" "$T/$m.glb" >/dev/null; npx gltf-transform meshopt "$T/$m.glb" "public/models/treehouse_$m.glb" --level high | tail -1; done; done; rm -r "$T"
