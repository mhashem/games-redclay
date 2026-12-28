# Photo scans

All scans are from [Poly Haven](https://polyhaven.com), released under CC0 (public domain): free to use, change and sell with no credit required. They were fetched from the `zuujis-cc0` mirror on GitHub. Everything else (trucks, driver, tyres, course, gates, sound) is made by our own code.

| In the game | Poly Haven scans |
|---|---|
| Road, gravel, mud | `red_mud_stones`, `red_dirt_mud_01`, `brown_mud_03` |
| Forest floor | `forest_leaves_02`, `brown_mud_leaves_01` |
| Bark | `bark_brown_02` |
| Trees and bushes (leaf cards) | `jacaranda_tree`, `island_tree_02`, `tree_small_02`, `pachira_aquatica_01` |
| Ferns, large leaves, grass | `fern_02`, `anthurium_botany_01`, `calathea_orbifolia_01`, `grass_medium_01` |
| Rocks | `rock_moss_set_01` |
| Sky | `kloofendal_48d_partly_cloudy_puresky` |

## Rebuilding
`npm ci`, then `tools/bake/fetch.sh` and `tools/bake/build.sh`. Checked for 1.0: every file comes out identical except `cards_c.webp` and `cards_n.webp`, which differ very slightly between compilers. Only commit the result if you meant to change the art.

Fonts: Saira Condensed and Saira Stencil One, from Google Fonts. 3D library: Babylon.js 9.38.1 (Apache 2.0). Physics: Jolt 1.1.2, JavaScript build (MIT).
