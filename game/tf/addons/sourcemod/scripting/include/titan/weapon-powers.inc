// The robot's powers on a Mythic or Exotic weapon (titantf/titan#1657). Which
// ones and how strong is titan/weapon-powers-rules; titan-robotweapons and
// titan-legends share this.
//
// The powers are attributes of the weapon itself, with TF2's "provide on
// active": they count while that weapon is in the hands and never else. So a
// switch, a drop, a break, a class change and a death end them with no clean-up
// of ours, nothing is ever left on the player, and two weapons never add up.
// (The weapon's own passive stats, such as more health on the back, then count in
// the hands only too.) They go on before the x1000 stats (titan/x1000) and
// the MvM upgrades (titan/mvm-upgrades), which build on what the weapon has.
// An Exotic one gives the robot's body as well: titan/weapon-body.
#if defined _titan_weapon_powers_included
 #endinput
#endif
#define _titan_weapon_powers_included

#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <titan/weapon-powers-rules>
#include <titan/weapon-body>
#include <tf2attributes>

/** The weapon with powers in each player's hands (reference). */
static int s_iPowersOn[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
/** Its name while its "off" line is due in the server log. */
static char s_sPowersLog[MAXPLAYERS + 1][96];

/**
 * Put the robot's powers on a new weapon entity that has its own stats, before
 * the player gets it. Nothing for a Base weapon. Returns how many went on.
 */
stock int TitanPowers_Put(int weapon, int defindex, TitanWeaponTier tier, const TitanWeaponRobot robot)
{
	if (tier == TitanWeaponTier_Base)
	{
		return 0;
	}
	int attrs[TITAN_FOUND_LISTED];
	float powers[TITAN_FOUND_LISTED];
	int count = TitanPowers_Of(robot, attrs, powers, sizeof(attrs));
	if (count == 0)
	{
		return 0;
	}
	int listed[TITAN_FOUND_LISTED];
	int used = TF2Attrib_ListDefIndices(weapon, listed) + 1; // and "provide on active"
	int put = 0;
	for (int i = 0; i < count; i++)
	{
		float own;
		bool has = TitanPowers_Own(weapon, attrs[i], own);
		if (!has)
		{
			if (used >= TITAN_POWERS_ON_WEAPON)
			{
				continue;
			}
			used++;
			// What the item always has counts as its own: one set on the weapon takes its place.
			has = TitanPowers_OwnOfItem(defindex, attrs[i], own);
		}
		TF2Attrib_SetByDefIndex(weapon, attrs[i], has ? TitanPowers_Join(attrs[i], own, powers[i]) : powers[i]);
		put++;
	}
	if (put > 0)
	{
		TF2Attrib_SetByDefIndex(weapon, TITAN_POWER_IN_HAND, 1.0);
	}
	return put;
}

/** The value of a stat set on this weapon entity. */
static stock bool TitanPowers_Own(int weapon, int attr, float &value)
{
	Address own = TF2Attrib_GetByDefIndex(weapon, attr);
	if (own == Address_Null)
	{
		return false;
	}
	value = TF2Attrib_GetValue(own);
	return true;
}

/** The value of a stat every item with this number has. */
static stock bool TitanPowers_OwnOfItem(int defindex, int attr, float &value)
{
	if (GetFeatureStatus(FeatureType_Native, "TF2Attrib_GetStaticAttribs") != FeatureStatus_Available)
	{
		return false;
	}
	int ids[16];
	float values[16];
	int count = TF2Attrib_GetStaticAttribs(defindex, ids, values);
	for (int i = 0; i < count && i < sizeof(ids); i++)
	{
		if (ids[i] == attr)
		{
			value = values[i];
			return true;
		}
	}
	return false;
}

/**
 * What the player has in their hands now: this weapon with its tier and robot,
 * or -1 for one of their own. Call it a frame after every switch and when the
 * weapon goes. `picked`: just taken, so the server log gets one line with what
 * went on and one when it came off.
 */
stock void TitanPowers_Carry(int client, int weapon, TitanWeaponTier tier, const TitanWeaponRobot robot, const char[] title, bool picked)
{
	int ref = weapon == -1 || tier == TitanWeaponTier_Base ? INVALID_ENT_REFERENCE : EntIndexToEntRef(weapon);
	if (ref == s_iPowersOn[client] && !(picked && ref != INVALID_ENT_REFERENCE))
	{
		return;
	}
	TitanPowers_Forget(client);
	if (ref == INVALID_ENT_REFERENCE)
	{
		return;
	}
	s_iPowersOn[client] = ref;
	TitanPowers_Refresh(client);
	if (tier == TitanWeaponTier_Exotic)
	{
		TitanBody_Carry(client, weapon, robot, title, picked);
	}
	if (!picked)
	{
		return;
	}
	int attrs[TITAN_FOUND_LISTED];
	float powers[TITAN_FOUND_LISTED];
	int count = TitanPowers_Of(robot, attrs, powers, sizeof(attrs));
	char list[384], word[8];
	int on = 0;
	for (int i = 0; i < count; i++)
	{
		float value;
		if (TitanPowers_Own(weapon, attrs[i], value))
		{
			on++;
			Format(list, sizeof(list), "%s %d=%.2f", list, attrs[i], value);
		}
	}
	TitanFound_TierName(tier, word, sizeof(word));
	strcopy(s_sPowersLog[client], sizeof(s_sPowersLog[]), title);
	LogMessage("weapon powers on \"%L\": %s, %s, %d of the robot's %d attributes:%s", client, title, word, on, robot.attrCount, on > 0 ? list : " -");
}

/** The weapon is out of the player's hands or gone, and its powers with it. */
stock void TitanPowers_Forget(int client)
{
	if (client < 1 || client > MaxClients || s_iPowersOn[client] == INVALID_ENT_REFERENCE)
	{
		return;
	}
	s_iPowersOn[client] = INVALID_ENT_REFERENCE;
	TitanBody_Forget(client);
	if (IsClientInGame(client))
	{
		TitanPowers_Refresh(client);
		if (s_sPowersLog[client][0] != '\0')
		{
			LogMessage("weapon powers off \"%L\": %s", client, s_sPowersLog[client]);
		}
	}
	s_sPowersLog[client][0] = '\0';
}

/** TF2 keeps the last attributes and move speed it worked out: make it do so again, once the weapon has changed. */
static stock void TitanPowers_Refresh(int client)
{
	RequestFrame(TitanPowers_OnRefresh, GetClientUserId(client));
}

public void TitanPowers_OnRefresh(any userId)
{
	int client = GetClientOfUserId(userId);
	if (client != 0 && IsClientInGame(client) && IsPlayerAlive(client))
	{
		TF2Attrib_ClearCache(client);
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01); // TF2 works out the move speed again
	}
}
