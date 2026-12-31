#!/usr/bin/env bash
# raw GLB from Blender → weld, quantise, meshopt → public/models. usage: work/blender/pack_treehouse.sh <folder of *_raw.glb> [treehouse_ext treehouse_room shrine]
set -e; D=$1; shift; T=$(mktemp -d); for n in "${@:-treehouse_ext treehouse_room}"; do for m in $n; do npx gltf-transform weld "$D/${m}_raw.glb" "$T/$m.glb" >/dev/null; npx gltf-transform meshopt "$T/$m.glb" "public/models/$m.glb" --level high | tail -1; done; done; rm -r "$T"
