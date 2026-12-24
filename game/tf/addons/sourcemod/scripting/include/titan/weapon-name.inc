// The name of a custom weapon on the screen (titantf/titan#1661). TF2 writes a
// weapon's name when a player switches to it, and for a custom one that is the
// stock weapon's: the player's own game looks it up, and a server can only send
// it numbers for an attribute, no text. Nothing on the server or in a HUD file
// can hide that label for custom weapons only. So titan-robotweapons and
// titan-legends show the real name themselves (a robot weapon's with its wear), for a
// moment, always in the same place, in the colour of its rarity.
#if defined _titan_weapon_name_included
 #endinput
#endif
#define _titan_weapon_name_included

#include <sdktools>
#include <titan/common/hudplace>
#include <titan/weapon-rarity>

#define TITAN_WEAPON_NAME_SECONDS 2.5

static Handle s_hWeaponName;
/** When the name on each player's screen goes; 0.0 = none there. */
static float s_fWeaponNameEnds[MAXPLAYERS + 1];

/** The player has this custom weapon in their hands now. */
stock void TitanWeaponName_Show(int client, TitanWeaponRarity rarity, const char[] label)
{
	s_fWeaponNameEnds[client] = GetGameTime() + TITAN_WEAPON_NAME_SECONDS;
	TitanWeaponName_Draw(client, rarity, label, TITAN_WEAPON_NAME_SECONDS);
}

/** The weapon in their hands is called something else now (it wore down): a name that is still on the screen follows. */
stock void TitanWeaponName_Update(int client, TitanWeaponRarity rarity, const char[] label)
{
	float left = s_fWeaponNameEnds[client] - GetGameTime();
	if (left > 0.1 && left <= TITAN_WEAPON_NAME_SECONDS)
	{
		TitanWeaponName_Draw(client, rarity, label, left);
	}
}

static stock void TitanWeaponName_Draw(int client, TitanWeaponRarity rarity, const char[] label, float seconds)
{
	if (s_hWeaponName == null)
	{
		s_hWeaponName = CreateHudSynchronizer();
	}
	int rgb = TitanRarity_Color(rarity);
	SetHudTextParams(-1.0, TitanHud_WeaponY(GameRules_GetProp("m_bPlayingMannVsMachine") != 0),
		seconds, (rgb >> 16) & 0xFF, (rgb >> 8) & 0xFF, rgb & 0xFF, 255, 0, 0.0, 0.1, 0.4);
	ShowSyncHudText(client, s_hWeaponName, "%s", label);
}

/** They took out another one, or it is gone: the name goes at once. Fine for a player without one, or who left. */
stock void TitanWeaponName_Hide(int client)
{
	if (client <= 0 || client > MaxClients || s_fWeaponNameEnds[client] == 0.0)
	{
		return;
	}
	s_fWeaponNameEnds[client] = 0.0;
	if (s_hWeaponName != null && IsClientInGame(client))
	{
		ClearSyncHud(client, s_hWeaponName);
	}
}
