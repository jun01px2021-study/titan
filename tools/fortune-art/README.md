# Fort Fortune art

Draws the pictures of a Fort Fortune map (#686) from the map itself: five
landmarks, each built, as a blueprint (`-plan`) and scorched (`-hit`), the
ground and the sky. `tracer.py` is a small path tracer that needs no Blender
and no graphics card; `looks.py` and `backdrop.py` hold the recipe of the first
ten maps, so new maps look like the old ones.

1. **Pack**, on a PC with TF2: `python map_pack.py pl_hoodoo_final --upload`. It
   needs numpy and Pillow. A pack holds the game's own textures: it goes to the
   draft release `theme-art-packs` (see `../theme-art/README.md`) and never into
   git, an artifact or a public release.
2. **Look**, on GitHub: `gh workflow run fortune-art.yml -f map=pl_hoodoo_final -f step=look`,
   then `gh run download <run id> -n fortune-art-pl_hoodoo_final-look`: small and coarse,
   to see that every landmark is in its frame.
3. **Full**: the same with `step=full`. Look at `sheet.png`, copy `fortune/` to
   `apps/web/public/arcade/fortune/` and paste `scene.txt` into `SCENES` in
   `apps/web/src/components/arcade/fortune/fortune-art.ts`.

To try other views without a push, add for example
`-f change='{"red-house": {"yaw": 215}}'`: it sets `box`, `yaw`, `pitch`, `cut`,
`key` or `fill` of a landmark for that run only, and its artifact ends in
`-try`. Never ship those pictures: put the values in `maps.json` and draw again.

`maps.json` says what is drawn. A landmark has its `box` in the map (two
corners, as `cl_showpos` shows them), the side it is seen from (`yaw`, `pitch`),
its place on the scene (`at`, `w`) and, when needed, `cut` (boxes to leave out),
`key` and `fill` (its light). The catalog (`packages/contracts/src/fortune-catalog.ts`)
may only list a map whose pictures are on main.
