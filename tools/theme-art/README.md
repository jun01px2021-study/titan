# Theme art

Draws the pictures of the animated profile themes (#1836) from the game's own
maps and models: Blender renders every layer of a scene with one pass a light,
and the light is mixed afterwards into day and night.

1. **Pack**, on a PC with TF2: `python pack.py map koth_lakeside_event --upload`,
   `python pack.py cast skull-island --upload` (`packs.json` lists them,
   `casts/` holds the long ones). Packs hold the game's own textures: they go to
   the draft release `theme-art-packs` and never into git or a public release.
2. **Look**, on GitHub: `gh workflow run theme-art.yml -f scene=skull-island -f step=look`,
   then `gh run download <run id> -n theme-art`: every view small, by day and by
   night, and each lamp alone.
3. **Full**: the same with `step=full`. `step=art -f passes=<run id>` only mixes
   again. Look at `sheet.png`, then commit the WebP to `apps/web/public/themes/`.

A scene is two files:

- `scenes/<slug>.py` says where: `PACKS`, `VIEWS` (cameras), `LOOK` (lamps by day
  and by night) and `build(stage)` (`stage.py`). What the scene makes itself,
  such as its profile frame, comes from `bench.py` and `made.py`.
  `"behind"` in a view draws each of its layers alone before those named there.
- `arts/<slug>.py` mixes the pictures: `layers(art, view, mode)` from back to
  front, and `art(art)` for the rest. `kit.py` writes what every theme has,
  `mix.py` holds the light, the fog and the sky.

`python spots.py skull-island mouth=240,5190,760` tells where a place of the map
lies on the layers, for the act on the site. To try a scene that is not pushed
yet, send it along as `files` (a base64 `tar.gz` of the changed files).
