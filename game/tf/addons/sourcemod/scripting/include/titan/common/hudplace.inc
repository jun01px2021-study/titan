// Heights of the centred HUD texts (titantf/titan#1649, docs/game/HUD.md). Near the top: under everything TF2 draws at the
// top of the screen. In Mann vs. Machine the wave panel, its robot icons and the boss or Tank bar end at about
// 17% of the height; one line of HUD text is about 3.7%.
#if defined _titan_common_hudplace_included
 #endinput
#endif
#define _titan_common_hudplace_included

/** What stays up while you play: the Legend you fight. Two lines. After a mission: its rating. */
#define TITAN_HUD_TOP_Y 0.18
/** News for a few seconds under that: level-ups, the Team Contract, a wait for the server, a REM. */
#define TITAN_HUD_NEWS_Y 0.26
/** The name of the custom weapon a player switches to (titan/weapon-name), between the health and the ammo; a long one above them. */
#define TITAN_HUD_WEAPON_Y      0.88
#define TITAN_HUD_WEAPON_LONG_Y 0.80
