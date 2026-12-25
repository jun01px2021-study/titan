# Fort Fortune art credits

Every picture in this folder comes from Team Fortress 2's own game files. Team
Fortress 2 art is by Valve Corporation, used as fan content under Valve's
content guidelines; titan.tf is not affiliated with or endorsed by Valve.
No picture here was drawn by AI.

Game files: `Team Fortress 2/tf/tf2_textures_dir.vpk` (textures) and
`tf2_misc_dir.vpk` (models), read with srctools. Maps are the `.bsp` files in
`tf/maps/`. The landmark renders were made with the shared titan-tf2-render
pipeline (Blender 4.5 with the SourceIO add-on): the map's own brushes, props
and textures, cut to a box, lit in the backpack icon style. Hoodoo, Hightower,
Gorge, Lakeside and Frontier were drawn by `tools/fortune-art`, a small path
tracer that reads the same kind of map data and follows the same light and looks.

Makers of these five maps, as the Official TF2 Wiki names them:

| Map | Made by |
| --- | --- |
| Hoodoo | Tim "YM" Johnson, Jeroen "Snipergen" Dessaux, Fay L. "nineaxis" Fabry, Drew "Oxy" Fletcher |
| Hightower | Valve |
| Gorge | Valve |
| Lakeside | Valentin "3DNJ" Levillain |
| Frontier | Patrick "MangyCarface" Mulholland, Arhurt |

## Reel symbols (`symbols/`)

| File | What it is | Source |
| --- | --- | --- |
| `coin.webp` | Silver Summer 2015 operation coin backpack icon | `materials/backpack/player/items/crafting/coin_summer2015_silver_large.vtf` |
| `australium.webp` | Gold Summer 2015 operation coin backpack icon | `materials/backpack/player/items/crafting/coin_summer2015_gold_large.vtf` |
| `rocket.webp` | Rocket Launcher backpack icon | `materials/backpack/weapons/w_models/w_rocketlauncher_large.vtf` |
| `knife.webp` | Knife backpack icon | `materials/backpack/weapons/w_models/w_knife_large.vtf` |
| `uber.webp` | Mann vs. Machine Ubercharge canteen backpack icon | `materials/backpack/player/items/mvm_loot/all_class/mvm_flask_uber_large.vtf` |
| `sandvich.webp` | Sandvich backpack icon | `materials/backpack/weapons/c_models/c_sandwich/c_sandwich_large.vtf` |

## Raid crate

| File | What it is | Source |
| --- | --- | --- |
| `crate.webp` | Mann Co. Supply Crate backpack icon | `materials/backpack/player/items/crafting/crate_large.vtf` |

## Effects (`fx/`)

| File | What it is | Source |
| --- | --- | --- |
| `explosion-8x8.webp` | Explosion flipbook, 8 by 8 frames | `materials/effects/explosion/topsprite256_cg0.vtf` |
| `smoke-8x1.webp` | Lit smoke flipbook | `materials/effects/smokelit/smokelit.vtf` |
| `embers.webp` | Fire embers (additive light turned into alpha) | `materials/effects/fire_embers1.vtf` |
| `puff.webp` | Fireball puff | `materials/effects/fireball.vtf` |
| `sapper.webp` | Sapper backpack icon | `materials/backpack/weapons/w_models/w_sapper_large.vtf` |
| `blueprints.webp` | Engineer blueprints backpack icon | `materials/backpack/player/items/engineer/fwk_engineer_blueprints_large.vtf` |
| `toolbox.webp` | Construction kit backpack icon | `materials/backpack/player/items/crafting/construction_kit_large.vtf` |

The blueprint look of an unbuilt landmark (`*-plan.webp`) uses the Engineer's
`materials/models/buildables/sentry1/blueprint_build.vtf` paper. The scorch on a
hit landmark (`*-hit.webp`) uses `materials/decals/scorch1model.vtf`.

## Skies (`sky/`)

Each map's own 2D skybox, its four side faces joined into one strip.

| File | Source |
| --- | --- |
| `2fort.webp` | `materials/skybox/sky_tf2_04side.vtf` (and its mirror image) |
| `well.webp` | `materials/skybox/sky_well_01{ft,rt,bk,lf}.vtf` |
| `granary.webp` | `materials/skybox/sky_granary_01{ft,rt,bk,lf}.vtf` |
| `badwater.webp` | `materials/skybox/sky_hydro_01{ft,rt,bk,lf}.vtf` |
| `gravelpit.webp` | `materials/skybox/sky_gravel_01{ft,rt,bk,lf}.vtf` |
| `dustbowl.webp` | `materials/skybox/sky_dustbowl_01side.vtf` (and its mirror image) |
| `upward.webp` | `materials/skybox/sky_upwardside.vtf` (and its mirror image) |
| `thundermountain.webp` | `materials/skybox/sky_alpinestorm_01{ft,rt,bk,lf}.vtf` |
| `harvest.webp` | `materials/skybox/sky_harvest_01_side.vtf` (and its mirror image) |
| `viaduct.webp` | `materials/skybox/sky_morningsnow_01{ft,rt,bk,lf}.vtf` |
| `hoodoo.webp` | `materials/skybox/sky_goldrush_01{ft,rt,bk,lf}.vtf` |
| `hightower.webp` | `materials/skybox/sky_badlands_01{ft,rt,bk,lf}.vtf` |
| `gorge.webp` | `materials/skybox/sky_trainyard_01{ft,rt,bk,lf}.vtf` |
| `lakeside.webp` | `materials/skybox/sky_hydro_01{ft,rt,bk,lf}.vtf` |
| `frontier.webp` | `materials/skybox/sky_hydro_01{ft,rt,bk,lf}.vtf` |

## Ground (`ground/`)

The base texture of each map's main ground material.

| File | Source material |
| --- | --- |
| `2fort.webp` | `materials/nature/blendgroundtograss001.vmt` (`$basetexture2`) |
| `well.webp` | `materials/nature/blendgroundtograss001b.vmt` (`$basetexture2`) |
| `granary.webp` | `materials/nature/blendgrassground001.vmt` (`$basetexture`) |
| `badwater.webp` | `materials/nature/blendgroundtogravel005.vmt` (`$basetexture`) |
| `gravelpit.webp` | `materials/nature/gravelground001.vmt` (`$basetexture`) |
| `dustbowl.webp` | `materials/nature/rockground002.vmt` (`$basetexture`) |
| `upward.webp` | `materials/coalmines/blendgroundtograss_coalmines.vmt` (`$basetexture`) |
| `thundermountain.webp` | `materials/nature/blendgroundtograss008.vmt` (`$basetexture2`) |
| `harvest.webp` | `materials/harvest/ground_to_green_grass_001.vmt` (`$basetexture`) |
| `viaduct.webp` | `materials/nature/blendgrasstosnow001.vmt` (`$basetexture`) |
| `hoodoo.webp` | `materials/nature/blendgroundtogravel005.vmt` (`$basetexture`) |
| `hightower.webp` | `materials/nature/blendgroundtogravel005.vmt` (`$basetexture`) |
| `gorge.webp` | `materials/nature/blendgroundtograss007.vmt` (`$basetexture`) |
| `lakeside.webp` | `materials/egypt/sand_floor_blend_04_with_grass.vmt` (`$basetexture`) |
| `frontier.webp` | `materials/nature/blendgroundtogravel004.vmt` (`$basetexture`) |

## Landmarks (`maps/<map>/`)

Each landmark is a part of the real map, rendered from that map's own world
geometry and prop models. Every landmark has three files: `<id>.webp` (built),
`<id>-plan.webp` (blueprint) and `<id>-hit.webp` (scorched). The box is the
part of the map kept, in Source units `[x0, y0, z0, x1, y1, z1]`.

| Map file | Landmark | Box |
| --- | --- | --- |
| `maps/ctf_2fort.bsp` | `2fort/bridge` The Bridge | `[-270, -590, -300, 270, 590, 420]` |
| | `2fort/red-fort` RED Fort | `[-420, 540, -60, 1100, 2000, 900]` |
| | `2fort/blu-fort` BLU Fort | `[-1100, -2000, -60, 420, -540, 900]` |
| | `2fort/sewers` The Sewers | `[-900, 420, -560, 900, 1900, -70]` |
| | `2fort/intel-room` Intel Room | `[-900, 2950, -330, 250, 3750, 60]` |
| `maps/cp_well.bsp` | `well/railway` Railway Building | `[-1500, -1000, -900, 1300, 1000, 1100]` |
| | `well/red-rocket-room` RED Rocket Room | `[-1300, -6500, -900, 1300, -4700, 1100]` |
| | `well/blu-rocket-room` BLU Rocket Room | `[-1300, 4700, -900, 1300, 6500, 1100]` |
| | `well/red-yard` RED Yard | `[-1600, -2450, -900, 1400, -1000, 1100]` |
| | `well/blu-yard` BLU Yard | `[-1600, 1000, -900, 1400, 2450, 1100]` |
| `maps/cp_granary.bsp` | `granary/middle-point` Middle Point | `[-2800, -1100, -900, -200, 1100, 900]` |
| | `granary/red-hq` RED Headquarters | `[-2700, -6800, -900, -700, -4700, 900]` |
| | `granary/blu-hq` BLU Headquarters | `[-2700, 4400, -900, -200, 6700, 900]` |
| | `granary/red-house` RED House | `[-2700, -4200, -900, -500, -2400, 900]` |
| | `granary/blu-house` BLU House | `[-2700, 2300, -900, -500, 4200, 900]` |
| `maps/pl_badwater.bsp` | `badwater/bunker` The Bunker | `[-650, -1950, -600, 750, -550, 1200]` |
| | `badwater/roof` The Roof | `[-2100, -1700, -600, -600, -100, 1200]` |
| | `badwater/silos` The Silos | `[-3100, -2500, -600, -2000, -900, 1200]` |
| | `badwater/attic` The Attic | `[-2500, 1300, -600, -1000, 2800, 1200]` |
| | `badwater/pit` The Pit | `[-600, 150, -260, 800, 1650, 1200]` |
| `maps/cp_gravelpit.bsp` | `gravelpit/radio-tower` Radio Tower | `[-450, -700, -900, 750, 1000, 1000]` |
| | `gravelpit/radar` Radar | `[-2900, 3400, -900, -1600, 4800, 1000]` |
| | `gravelpit/laser-tower` Laser Tower | `[-3800, 300, -900, -1900, 2400, 1100]` |
| | `gravelpit/red-base` RED Base | `[-5600, 900, -900, -3700, 2900, 1100]` |
| | `gravelpit/siding` Rail Siding | `[-5200, 4500, -900, -2900, 6000, 1000]` |
| `maps/cp_dustbowl.bsp` | `dustbowl/pillbox` The Pillbox | `[-2640, -700, -150, -1600, -40, 1300]` |
| | `dustbowl/rocket` The Rocket | `[250, 400, -20, 830, 1000, 1300]` |
| | `dustbowl/factory` The Factory | `[-2720, -1520, -150, -1230, -900, 1300]` |
| | `dustbowl/balcony-house` Balcony House | `[-340, -620, -10, 440, 60, 1300]` |
| | `dustbowl/middle-building` Middle Building | `[-1180, -2460, -80, -320, -1400, 1300]` |
| `maps/pl_upward.bsp` | `upward/house` The House | `[700, -2600, 0, 1680, -1720, 1000]` |
| | `upward/spiral-bridge` Spiraling Bridge | `[-1650, 400, 200, -220, 1700, 1400]` |
| | `upward/tiles-building` Tiles Building | `[-560, -2080, 40, 850, -1040, 1400]` |
| | `upward/b-hut` B Hut | `[1450, 1150, 200, 2250, 1750, 1400]` |
| | `upward/pit` The Pit | `[-50, -820, 360, 1060, 100, 780]` |
| `maps/pl_thundermountain.bsp` | `thundermountain/log-house` Log House | `[-330, -2420, 60, 380, -1600, 1400]` |
| | `thundermountain/spiral` The Spiral | `[3250, 2900, 40, 4100, 3600, 2200]` |
| | `thundermountain/sawmill` The Sawmill | `[-4020, 1250, 300, -3050, 2400, 2200]` |
| | `thundermountain/barn` The Barn | `[-4650, -850, 0, -3250, 260, 2200]` |
| | `thundermountain/binksi-logging` Binksi Logging | `[2950, 3850, 0, 5000, 5700, 2200]` |
| `maps/koth_harvest_final.bsp` | `harvest/red-farmhouse` RED Farmhouse | `[-1720, -1870, -400, 270, -230, 1100]` |
| | `harvest/center-shed` Center Shed | `[-380, -250, -400, 380, 250, 1100]` |
| | `harvest/blu-farmhouse` BLU Farmhouse | `[-270, 230, -400, 1720, 1870, 1100]` |
| | `harvest/red-side-shed` RED Side Shed | `[720, -1280, -400, 1180, -770, 1100]` |
| | `harvest/blu-side-shed` BLU Side Shed | `[-1180, 770, -400, -720, 1280, 1100]` |
| `maps/koth_viaduct.bsp` | `viaduct/red-scullery` RED Scullery | `[-1000, 1480, -80, 160, 2380, 1600]` |
| | `viaduct/viaduct` The Viaduct | `[-2750, -420, -100, -850, 420, 1600]` |
| | `viaduct/blu-scullery` BLU Scullery | `[-1000, -2380, -80, 160, -1480, 1600]` |
| | `viaduct/shack` The Shack | `[-2850, -520, -60, -2100, 520, 480]` |
| | `viaduct/transition-building` Transition Building | `[-2870, 1540, -60, -1380, 2260, 1600]` |
| `maps/pl_hoodoo_final.bsp` | `hoodoo/red-house` RED House | `[2100, 815, 100, 3700, 2000, 1000]` |
| | `hoodoo/tin-mill` The Tin Mill | `[1450, -3700, -60, 2680, -2660, 950]` |
| | `hoodoo/blu-warehouse` BLU Warehouse | `[4900, 285, -60, 6050, 1460, 900]` |
| | `hoodoo/lookout` The Lookout | `[-7300, 440, 40, -5850, 1780, 900]` |
| | `hoodoo/final-depot` The Final Depot | `[-8690, -1330, 100, -7740, -130, 960]` |
| `maps/plr_hightower.bsp` | `hightower/red-warehouse` RED Warehouse | `[6600, 5750, -120, 8000, 6950, 1200]` |
| | `hightower/tower` The Tower | `[6000, 6900, -150, 7250, 8300, 1800]` |
| | `hightower/blu-warehouse` BLU Warehouse | `[6700, 8250, -120, 7950, 9600, 1200]` |
| | `hightower/cliff-shack` The Cliff Shack | `[8000, 7050, -300, 8950, 8050, 900]` |
| | `hightower/lifts` The Lifts | `[4950, 6750, -60, 6000, 8450, 1700]` |
| `maps/cp_gorge.bsp` | `gorge/gatehouse` The Gatehouse | `[-6950, 4700, -120, -5100, 6140, 1200]` |
| | `gorge/mountain-yard` The Mountain Yard | `[-6950, 6600, -120, -5200, 8180, 1200]` |
| | `gorge/silo` The Silo | `[-5700, 2950, -130, -4810, 3930, 1300]` |
| | `gorge/point-b` Point B | `[-6450, 950, -140, -5570, 1850, 240]` |
| | `gorge/loading-bay` The Loading Bay | `[-5000, 2600, -140, -3590, 3480, 1200]` |
| `maps/koth_lakeside_final.bsp` | `lakeside/red-house` RED House | `[900, -300, -60, 1750, 1200, 900]` |
| | `lakeside/temple` The Temple | `[-700, -1960, -60, 700, -500, 900]` |
| | `lakeside/blu-house` BLU House | `[-1750, -300, -60, -900, 1200, 900]` |
| | `lakeside/point` The Point | `[-600, -560, -120, 600, 880, 900]` |
| | `lakeside/ruins` The Ruins | `[560, 720, -60, 2050, 1260, 900]` |
| `maps/pl_frontier_final.bsp` | `frontier/blu-station` BLU Station | `[1700, -4690, -900, 2500, -3650, 600]` |
| | `frontier/towers` The Towers | `[-3000, 700, 300, -1600, 2500, 1900]` |
| | `frontier/hill-house` The Hill House | `[2900, 520, 150, 3650, 1350, 900]` |
| | `frontier/cart-shed` The Cart Shed | `[392, -4090, -215, 1300, -2560, 600]` |
| | `frontier/grain-mill` The Grain Mill | `[3100, -2612, -200, 4026, -1680, 900]` |

Scenery that is never built:

| File | What it is | Source model |
| --- | --- | --- |
| `maps/badwater/cart.webp` | The Badwater bomb cart | `models/props_trainyard/bomb_cart.mdl` |

## Sounds

The sounds of Fort Fortune and of the jackpot draw are Team Fortress 2's own,
from `tf2_sound_misc_dir.vpk`, made into small `.mp3` files. They are not in the
repository: FastDL keeps them in `tf/resource/hype-web/sounds/` and the site's
`/tf2-sounds` route passes them on (`apps/web/src/lib/tf2-sounds.ts`).

| File | Source |
| --- | --- |
| `big-win.mp3` | `sound/ui/itemcrate_smash_ultrarare_short.wav` |
| `bonus-spins.mp3` | `sound/ui/credits_updated.wav` |
| `build.mp3` | `sound/weapons/wrench_hit_build_success1.wav` |
| `coins.mp3` | `sound/mvm/mvm_money_pickup.wav` |
| `crate-open.mp3` | `sound/ui/itemcrate_smash_common.wav` |
| `crate-shuffle.mp3` | `sound/ui/itemcrate_shuffle.wav` |
| `crowd-cheer.mp3` | `sound/passtime/crowd_cheer.wav` |
| `explosion.mp3` | `sound/weapons/explode1.wav` |
| `map-finished.mp3` | `sound/misc/your_team_won.mp3` |
| `raid.mp3` | `sound/player/spy_uncloak.wav` |
| `reel-stop.mp3` | `sound/ui/trade_up_apply_stamp.wav` |
| `repair.mp3` | `sound/weapons/wrench_hit_build_success2.wav` |
| `rocket-shot.mp3` | `sound/weapons/rocket_shoot.wav` |
| `shield.mp3` | `sound/weapons/medi_shield_deploy.wav` |
| `shield-break.mp3` | `sound/player/spy_shield_break.wav` |
| `upgrade.mp3` | `sound/mvm/mvm_bought_upgrade.wav` |
