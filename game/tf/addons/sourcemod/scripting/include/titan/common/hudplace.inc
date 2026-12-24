// Heights of the centred HUD texts (titantf/titan#1649, docs/game/HUD.md). Near the top: under everything TF2 draws at the
// top of the screen. In Mann vs. Machine the wave panel, its robot icons and the boss or Tank bar end at about
// 17% of the height; one line of HUD text is about 3.7%.
#if defined _titan_common_hudplace_included
 #endinput
#endif
#define _titan_common_hudplace_included

/** What stays up while you play: the Legend you fight, three lines (#1839). After a mission: its rating. */
#define TITAN_HUD_TOP_Y 0.18
/** News for a few seconds under that, two lines: level-ups, the Team Contract, a wait for the server, a REM. */
#define TITAN_HUD_NEWS_Y 0.30
/**
 * The name of the custom weapon a player switches to (titan/weapon-name). In Mann vs. Machine between the health and
 * the ammo, a long one above them. Other maps have their flags, control points or cart there, from 67% of the height
 * down (stock HUD): the name goes over the crosshair, under the news.
 */
#define TITAN_HUD_WEAPON_Y      0.88
#define TITAN_HUD_WEAPON_LONG_Y 0.76
#define TITAN_HUD_WEAPON_GOAL_Y 0.38
/** A name longer than this reaches the health or the ammo on a 4:3 screen. */
#define TITAN_HUD_WEAPON_SHORT  48

/** The height for a weapon's name of `length` characters. */
stock float TitanHud_WeaponY(bool mvm, int length)
{
	if (!mvm)
	{
		return TITAN_HUD_WEAPON_GOAL_Y;
	}
	return length > TITAN_HUD_WEAPON_SHORT ? TITAN_HUD_WEAPON_LONG_Y : TITAN_HUD_WEAPON_Y;
}
