# Human models for the ragdoll: sources and licenses

Files: `gardener.glb` (man, 1.78 m), `lady.glb` (woman, 1.64 m). Used by `../ragdoll.js` and `../../../pieces/physics-sketch/`.

**Origin.** Made in Blender with MPFB 2.0.17 (MakeHuman for Blender) for the "Gazeciarz" game, copied from `F:\AI - Tests\.archive\gazeciarz-petle\assets\export\`. The glb files themselves carry no license metadata (the only metadata is the exporter, "Khronos glTF Blender I/O v5.2.40"). The licenses below come from our own record of every asset, `gazeciarz-petle\assets\CREDITS.md`, and were not checked against the MakeHuman asset pages again.

**What is in them, all CC0:**

| part | asset | author | license (as recorded) |
|---|---|---|---|
| body, face, eyes, eyebrows, eyelashes, hair, skeleton (both) | MakeHuman system assets | MakeHuman team | CC0 |
| man: work overalls | male_worksuit01 | MakeHuman team | CC0 |
| man: boots | culturalibre_male_boots | culturalibre | CC-0 |
| man: hat | fedora_cocked | MakeHuman team | CC0 |
| woman: dress | toigo_halter_dress_knee_length | MRT | CC0 |
| woman: shoes | toigo_ballet_flats_with_bows | MRT | CC0 |

**Changes made for this project:** the animation clips were removed (the originals carried clips from Mixamo and from Quaternius' Universal Animation Library; neither is shipped here), textures kept at their original 256 px. Nothing else was edited (same mesh, same skeleton, same weights).

**Why these two.** Several other models in that folder (`jogger`, `boy`, `suit`, `kid`, `belly`, `grandpa`, `granma`) have shoes or tops under CC BY (punkduck CC BY 3.0, mindfront CC BY 4.0, culturalibre sneakers, elvs clothes CC BY). They are NOT copied here. If you add one, add its attribution (author, license, source) to this file.

**Not checked:** the licenses on the MakeHuman community asset pages today; whether the texture files inside the glb match the asset they are named after.

## `mannequin.gltf`: the crash-test-dummy look

- **What:** "Prototyping Mannequin" by **burning_barb**, a segmented mannequin (body pieces plus joint rings, two meshes, no rig).
- **Source:** https://burning-barb.itch.io/mannequin (downloaded 03.12.2026 as the free "name your own price" option). It is also mirrored on CGTrader as "FREE Prototyping Mannequin Rig".
- **License:** CC0. This is stated on the page, and the author confirmed in the comments that commercial use is allowed. No credit is required, but we credit the author anyway.
- **Changes:** none to the file. `pieces/physics-sketch/character.js` splits it into islands at load time, fits each island to a ragdoll segment and recolours it as a crash-test dummy.
