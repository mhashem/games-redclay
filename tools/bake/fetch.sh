#!/usr/bin/env bash
# Downloads only the Poly Haven scans (CC0) that the game uses, from a CC0 mirror on GitHub. About 1K size each.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p scans; cd scans
get() { local dir=$1 repo=$2; shift 2; [ -d "$dir" ] || git clone -q --depth 1 --filter=blob:none --no-checkout "https://github.com/zuujis-cc0/$repo" "$dir"; git -C "$dir" checkout -q HEAD -- "$@"; }
get n1 polyhaven-models-nature anthurium_botany_01/1k calathea_orbifolia_01/1k fern_02/1k
get n2 polyhaven-models-nature-2 island_tree_02/1k grass_medium_01/1k
get n3 polyhaven-models-nature-3 jacaranda_tree/1k pachira_aquatica_01/1k
get n5 polyhaven-models-nature-5 rock_moss_set_01/1k tree_small_02/1k shrub_02/1k searsia_lucida/1k
get g polyhaven-textures-ground-and-terrain brown_mud_03/1k brown_mud_leaves_01/1k
get g-2 polyhaven-textures-ground-and-terrain-2 forest_leaves_02/1k
get g-4 polyhaven-textures-ground-and-terrain-4 red_mud_stones/1k red_dirt_mud_01/1k
get wood polyhaven-textures-wood bark_brown_02/1k
get sky polyhaven-hdris-pure-skies kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_2k.hdr
