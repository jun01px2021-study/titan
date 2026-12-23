// Letting go of a weapon found in the fight (titantf/titan#1468): the parts
// titan-robotweapons (letgo.sp) and titan-legends (weapon-letgo.sp) share. The
// player drops it with TF2's own drop key (`dropitem`, L by default) or
// !dropweapon and gets their own weapon back. That gives nothing for free:
// health, clips, ammo, metal and cloak stay at most what they were. The
// intelligence goes first while the player carries one.
#if defined _titan_letgo_included
 #endinput
#endif
#define _titan_letgo_included

#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/chat>
#include <titan/common/tf2>
#include <titan/letgo-rules>

/**
 * titan-legends answers !dropweapon for the weapons of the Legends: whether it
 * dropped one of this player's in the last moment. titan-robotweapons asks a
 * frame after the command, before it says there was nothing to drop.
 */
native bool TitanLegends_LetGoNow(int client);

/** Annotation id of the drop key hint, + client. */
#define TITAN_LETGO_HINT_ID 89500
#define TITAN_LETGO_HINT_SECONDS 7.0
/** A weapon dropped in the air falls at most this far (units). */
#define TITAN_LETGO_FALL    2000.0
/** Ammo types of a player that a loadout refills: primary, secondary, metal and two throwables. */
#define TITAN_LETGO_AMMO    5
/** The one of them that is metal: a weapon found in the fight never brings any. */
#define TITAN_LETGO_METAL   3

/** What a player has left to shoot; -1 = a weapon without a clip. */
enum struct TitanAmmo
{
	int clip[3];
	int reserve[TITAN_LETGO_AMMO + 1];
	float cloak;
	/** ÜberCharge of the medigun they carry (0.0 to 1.0). */
	float charge;
	/** The weapon entity of each slot, -1 = none (TitanAmmo_Given). */
	int weapon[3];
}

/* What a player had left before they let go of a weapon: those of the other slots come back with it (#1682). */
static TitanAmmo s_KeptAmmo[MAXPLAYERS + 1];
static bool s_bKeptAmmo[MAXPLAYERS + 1];
/* The tick TF2 gives them their own loadout in with no new ammo. */
static int s_iKeptTick[MAXPLAYERS + 1] = { -1, ... };

/* The tick a player's intelligence fell in: that key press was for it. */
static int s_iLetGoFlagTick[MAXPLAYERS + 1] = { -1, ... };

stock void TitanLetGo_Start()
{
	HookEntityOutput("item_teamflag", "OnDrop", TitanLetGo_OnFlagDrop);
}

public void TitanLetGo_OnFlagDrop(const char[] output, int caller, int activator, float delay)
{
	if (activator > 0 && activator <= MaxClients)
	{
		s_iLetGoFlagTick[activator] = GetGameTickCount();
	}
}

/**
 * The player carries the intelligence, or dropped it with this very key press.
 * Machine Attacks parents its flag to the player without the game's own
 * "carries an item" (titan-mvm/ma-intel.sp).
 */
stock bool TitanLetGo_HasFlag(int client)
{
	if (s_iLetGoFlagTick[client] == GetGameTickCount()
		|| (HasEntProp(client, Prop_Send, "m_hItem") && GetEntPropEnt(client, Prop_Send, "m_hItem") != -1))
	{
		return true;
	}
	int flag = -1;
	while ((flag = FindEntityByClassname(flag, "item_teamflag")) != -1)
	{
		if (GetEntPropEnt(flag, Prop_Data, "m_hMoveParent") == client)
		{
			return true;
		}
	}
	return false;
}

/** The floor under the player's feet (their feet when there is none in reach). */
stock void TitanLetGo_Floor(int client, float origin[3])
{
	static const float down[3] = { 90.0, 0.0, 0.0 };
	GetClientAbsOrigin(client, origin);
	float start[3];
	start = origin;
	start[2] += 16.0;
	Handle trace = TR_TraceRayFilterEx(start, down, MASK_PLAYERSOLID_BRUSHONLY, RayType_Infinite, TitanLetGo_OnFloorTrace);
	if (TR_DidHit(trace))
	{
		float end[3];
		TR_GetEndPosition(end, trace);
		if (origin[2] - end[2] <= TITAN_LETGO_FALL)
		{
			origin[2] = end[2];
		}
	}
	delete trace;
}

public bool TitanLetGo_OnFloorTrace(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/** Tell a player who just took a weapon how to drop it: their own drop key in front of them, and the command in chat. */
stock void TitanLetGo_Hint(int client)
{
	Titan_PrintPlain(client, "Want your own weapon back? Press your \x05drop item\x01 key or type \x05!dropweapon\x01 to drop this one.");
	Event event = CreateEvent("show_annotation", true);
	if (event == null)
	{
		return;
	}
	float pos[3], angles[3], ahead[3];
	GetClientEyePosition(client, pos);
	GetClientEyeAngles(client, angles);
	GetAngleVectors(angles, ahead, NULL_VECTOR, NULL_VECTOR);
	ScaleVector(ahead, 160.0);
	AddVectors(pos, ahead, pos);
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2]);
	event.SetInt("id", TITAN_LETGO_HINT_ID + client);
	event.SetFloat("lifetime", TITAN_LETGO_HINT_SECONDS);
	event.SetInt("visibilityBitfield", 1 << (client & 31));
	event.SetBool("show_distance", false);
	event.SetBool("show_effect", false);
	// The client puts the player's own key in place of %dropitem%.
	event.SetString("text", "Press %dropitem% to drop it again");
	event.SetString("play_sound", "misc/null.wav");
	event.FireToClient(client);
	event.Cancel();
}

/* ------------------------------- no free ammo ------------------------------- */

/** Rounds in the weapon's clip, -1 for no weapon or no clip. */
stock int TitanAmmo_Clip(int weapon)
{
	return weapon > MaxClients && IsValidEntity(weapon) && HasEntProp(weapon, Prop_Send, "m_iClip1")
		? GetEntProp(weapon, Prop_Send, "m_iClip1") : -1;
}

/** The weapon's clip holds at most `most` rounds. */
stock void TitanAmmo_LimitClip(int weapon, int most)
{
	int now = TitanAmmo_Clip(weapon);
	int left = TitanAmmo_AtMost(now, most);
	if (left != now)
	{
		SetEntProp(weapon, Prop_Send, "m_iClip1", left);
	}
}

/** Remember what the player has left, before a change of weapon fills it up. */
stock void TitanAmmo_Save(int client, TitanAmmo ammo)
{
	for (int slot = 0; slot < sizeof(TitanAmmo::clip); slot++)
	{
		ammo.weapon[slot] = GetPlayerWeaponSlot(client, slot);
		ammo.clip[slot] = TitanAmmo_Clip(ammo.weapon[slot]);
	}
	for (int type = 1; type <= TITAN_LETGO_AMMO; type++)
	{
		ammo.reserve[type] = GetEntProp(client, Prop_Send, "m_iAmmo", _, type);
	}
	ammo.cloak = GetEntPropFloat(client, Prop_Send, "m_flCloakMeter");
	ammo.charge = TitanAmmo_HasCharge(ammo.weapon[1]) ? GetEntPropFloat(ammo.weapon[1], Prop_Send, "m_flChargeLevel") : 0.0;
}

/** The weapon is a medigun. */
stock bool TitanAmmo_HasCharge(int weapon)
{
	return weapon > MaxClients && IsValidEntity(weapon) && HasEntProp(weapon, Prop_Send, "m_flChargeLevel");
}

/** The ammo type the weapon shoots (1 to TITAN_LETGO_AMMO), 0 for none. */
stock int TitanAmmo_Type(int weapon)
{
	if (weapon <= MaxClients || !IsValidEntity(weapon) || !HasEntProp(weapon, Prop_Send, "m_iPrimaryAmmoType"))
	{
		return 0;
	}
	int type = GetEntProp(weapon, Prop_Send, "m_iPrimaryAmmoType");
	return type >= 1 && type <= TITAN_LETGO_AMMO ? type : 0;
}

/**
 * The player took `weapon` for `slot`; `before` is what they had left (TitanAmmo_Save).
 * A new one brings its own ammo and nothing for the weapons of the other slots.
 * One a player `used` comes with the `clip` left in it, so dropping it and
 * taking it again gives no free rounds.
 */
stock void TitanAmmo_Taken(int client, TitanAmmo before, int weapon, int slot, bool used, int clip)
{
	before.clip[slot] = used ? clip : -1;
	int type = TitanAmmo_Type(weapon);
	if (!used && type != 0 && type != TITAN_LETGO_METAL)
	{
		before.reserve[type] = -1;
	}
	TitanAmmo_Limit(client, before);
}

/** After the change: nothing holds more than it did in `before`. */
stock void TitanAmmo_Limit(int client, const TitanAmmo before)
{
	for (int slot = 0; slot < sizeof(TitanAmmo::clip); slot++)
	{
		TitanAmmo_LimitClip(GetPlayerWeaponSlot(client, slot), before.clip[slot]);
	}
	for (int type = 1; type <= TITAN_LETGO_AMMO; type++)
	{
		int now = GetEntProp(client, Prop_Send, "m_iAmmo", _, type);
		int left = TitanAmmo_AtMost(now, before.reserve[type]);
		if (left != now)
		{
			SetEntProp(client, Prop_Send, "m_iAmmo", left, _, type);
		}
	}
	if (GetEntPropFloat(client, Prop_Send, "m_flCloakMeter") > before.cloak)
	{
		SetEntPropFloat(client, Prop_Send, "m_flCloakMeter", before.cloak);
	}
}

/* ------------------ the weapons of the other slots (#1682) ------------------ */

/**
 * TF2 gives the player their own loadout with no new ammo now. The found weapons
 * of the other slots come back a moment later and must have the rounds they have
 * now, not those of TF2's weapon that stands there meanwhile.
 */
stock void TitanAmmo_Keep(int client)
{
	s_iKeptTick[client] = GetGameTickCount();
	if (!s_bKeptAmmo[client]) // else they wait to come back already: what stands there now is not theirs
	{
		TitanAmmo_Save(client, s_KeptAmmo[client]);
		s_bKeptAmmo[client] = true;
	}
}

stock void TitanAmmo_ForgetKept(int client)
{
	s_bKeptAmmo[client] = false;
	s_iKeptTick[client] = -1;
}

/** In post_inventory_application: this loadout brings no new ammo (TitanAmmo_Keep). A real resupply fills everything. */
stock bool TitanAmmo_IsKept(int client)
{
	if (s_iKeptTick[client] == GetGameTickCount())
	{
		return true;
	}
	TitanAmmo_ForgetKept(client);
	return false;
}

/**
 * The player's found weapons are back; `before` is what they had left just before
 * that (TitanAmmo_Save). Each weapon that came back has the rounds and charge it
 * had when the player let go of another one, and nothing else got more.
 */
stock void TitanAmmo_Given(int client, TitanAmmo before)
{
	if (!s_bKeptAmmo[client])
	{
		s_KeptAmmo[client] = before;
	}
	for (int slot = 0; slot < sizeof(TitanAmmo::clip); slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon == before.weapon[slot])
		{
			continue;
		}
		before.clip[slot] = s_KeptAmmo[client].clip[slot];
		int type = TitanAmmo_Type(weapon);
		if (type != 0)
		{
			before.reserve[type] = s_KeptAmmo[client].reserve[type];
		}
		if (slot == 1 && TitanAmmo_HasCharge(weapon))
		{
			SetEntPropFloat(weapon, Prop_Send, "m_flChargeLevel", s_KeptAmmo[client].charge);
		}
	}
	TitanAmmo_Limit(client, before);
	TitanAmmo_ForgetKept(client);
}

/* ------------------------------ own weapon back ----------------------------- */

/**
 * The player's `weapon` goes and they get their own loadout back, the weapon of
 * that slot in their hands. It is removed first: the game keeps a weapon that
 * looks like the player's own, bonuses included. Health stays what it was;
 * without `refill` so does the ammo. TF2 replaces the weapons of the other slots
 * too: both plugins give theirs back after post_inventory_application.
 */
stock void TitanLetGo_Restore(int client, int weapon, bool refill)
{
	int slot = -1;
	for (int i = 0; i <= 2; i++)
	{
		if (GetPlayerWeaponSlot(client, i) == weapon)
		{
			slot = i;
		}
	}
	bool inHands = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == weapon;
	int health = GetClientHealth(client);
	TitanAmmo ammo;
	TitanAmmo_Save(client, ammo);
	if (refill)
	{
		TitanAmmo_ForgetKept(client);
	}
	else
	{
		TitanAmmo_Keep(client);
	}
	if (inHands)
	{
		// A spinning minigun and a sniper's zoom slow the player down.
		TF2_RemoveCondition(client, TFCond_Slowed);
		TF2_RemoveCondition(client, TFCond_Zoomed);
	}
	if (slot != -1)
	{
		TF2_RemoveWeaponSlot(client, slot);
	}
	TF2_RegeneratePlayer(client);
	// Far above their own full health: a robot's body (titan/weapon-body) ended just now, and its health goes with it.
	int full = GetClientHealth(client);
	SetEntityHealth(client, health > full * 2 ? full : health);
	if (!refill)
	{
		TitanAmmo_Limit(client, ammo);
	}
	if (inHands && slot != -1)
	{
		Titan_SwitchToSlot(client, slot);
	}
}
