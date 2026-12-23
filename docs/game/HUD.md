# HUD text of the game plugins

The one rule: **no plugin text for what TF2's own HUD already shows.** TF2 has the clocks, the wave number, the
robot icons, the credits, the boss or Tank bar and the players' health. A text next to one of them says only what
that element cannot: which Legend it is and its stage, your damage (titantf/titan#1649).

- **Clocks**: never as text. Attack on Teufort's own clock text is off (`aot_clock_hud 0`,
  `game/custom/mvm/cfg/aot.cfg`).
- **Boss health**: on TF2's boss bar. A Legend's text has its health, in percent, only while the bar shows
  another boss, a Tank or another Legend.
- **Places**: the top of the screen is TF2's. The wave panel, its icons and the boss or Tank bar end at about 17%
  of the height, on the stock HUD and on custom ones. Centred text near the top uses the heights in
  `include/titan/common/hudplace.inc`, never a number of its own:

| Height | Name | For |
| --- | --- | --- |
| 0.18 | `TITAN_HUD_TOP_Y` | what stays while you play, two lines: the Legend. After a mission: its rating |
| 0.26 | `TITAN_HUD_NEWS_Y` | a few seconds of news: level-ups, Team Contract, a wait for the server, a REM, the New Year countdown |
| 0.88 | `TITAN_HUD_WEAPON_Y` | Mann vs. Machine, 2.5 seconds after a switch to a custom weapon: its name in the color of its rarity (#1661), between the health and the ammo. TF2's own label there says the stock weapon's name, and a server cannot change it |
| 0.76 | `TITAN_HUD_WEAPON_LONG_Y` | the same for a name of more than 48 characters, above the health and the ammo |
| 0.38 | `TITAN_HUD_WEAPON_GOAL_Y` | the same name on every other map: flags, control points and the cart are at the bottom there |

- **Run timer** (MvM, #1653, #1764): in the game's hint panel during the whole mission, always two lines: the run's time
  with the wave's in brackets, `12:34 (+1:05)`, over `[Wave 5]`, or `[Setup]` in a break. It has no sound; another
  plugin's hint stays 4 seconds first. The stars (`★★★★☆` and the last second they are kept), PR and WR are one block of
  the side panel, first of the wave and then of the mission, with the time left to beat each in brackets. A new plugin does not send
  a hint more often than it must: each one covers the clock.
- **Strange display** (Idle server only, #1754): the left edge, 0.03 from the side and 0.2 from the top, up to 11
  lines: under the level HUD and above the chat. Nothing else of ours goes there.
- One line of HUD text is about 3.7% of the height. Count your lines before you pick a place.
- Survival missions have no text of ours: TF2's wave panel shows them. Side objectives are on the side panel of
  `titan-hud`, at the edge of the screen.
