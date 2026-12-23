// The name of a custom weapon on the screen (titantf/titan#1661). TF2 writes a
// weapon's name when a player switches to it, and for a custom one that is the
// stock weapon's: the player's own game looks it up, and a server can only send
// it numbers for an attribute, no text. So titan-robotweapons and titan-legends
// show the real name themselves, for a moment, in the colour of its rarity.
#if defined _titan_weapon_name_included
 #endinput
#endif
#define _titan_weapon_name_included

#include <sdktools>
#include <titan/common/hudplace>
#include <titan/weapon-rarity>

#define TITAN_WEAPON_NAME_SECONDS 2.5
/** A name longer than this reaches the health or the ammo on a 4:3 screen, so it stands above them. */
#define TITAN_WEAPON_NAME_SHORT   48

static Handle s_hWeaponName;

/** The player has this custom weapon in their hands now. */
stock void TitanWeaponName_Show(int client, TitanWeaponRarity rarity, const char[] title)
{
	if (s_hWeaponName == null)
	{
		s_hWeaponName = CreateHudSynchronizer();
	}
	int rgb = TitanRarity_Color(rarity);
	SetHudTextParams(-1.0, strlen(title) > TITAN_WEAPON_NAME_SHORT ? TITAN_HUD_WEAPON_LONG_Y : TITAN_HUD_WEAPON_Y,
		TITAN_WEAPON_NAME_SECONDS, (rgb >> 16) & 0xFF, (rgb >> 8) & 0xFF, rgb & 0xFF, 255, 0, 0.0, 0.1, 0.4);
	ShowSyncHudText(client, s_hWeaponName, "%s", title);
}

/** They took out another one: the name goes at once. */
stock void TitanWeaponName_Hide(int client)
{
	if (s_hWeaponName != null)
	{
		ClearSyncHud(client, s_hWeaponName);
	}
}
