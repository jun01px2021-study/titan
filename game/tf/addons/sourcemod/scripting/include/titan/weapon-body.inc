// The robot's body while an Exotic weapon is in the hands (titantf/titan#1657):
// its health, its size and its look. How much is titan/weapon-body-rules;
// titan/weapon-powers calls this, so titan-robotweapons and titan-legends share it.
//
// The body goes on a moment after the weapon came out and off in the very think
// the weapon is no longer in the hands. The max health is what TF2 is told each
// time it asks (SDKHook_GetMaxHealth), never a stat on the player, so nothing can
// stay behind. The health keeps its part of the max both ways. The size waits
// until there is room, to grow as well as to come back from a small robot's.
// A size or a model of something else (Titan+ body size, Giant Yourself, a skin)
// stays as it is.
#if defined _titan_weapon_body_included
 #endinput
#endif
#define _titan_weapon_body_included

#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/tf2>
#include <titan/found-weapon-rules>
#include <titan/weapon-body-rules>

/** Seconds from the weapon in the hands to the body: one of the other plugin's weapon takes its body off first. */
#define TITAN_BODY_WAIT  0.1
/** Seconds between two looks for room. */
#define TITAN_BODY_RETRY 0.25
/** A dead holder keeps the look this long, so the body on the ground is the robot. */
#define TITAN_BODY_DEAD  0.2
/** m_nRenderFX of a player whose own model a skin hides (titan-cosmetics). */
#define TITAN_BODY_SKINNED 6

enum struct TitanBody
{
	/** The Exotic weapon (reference) and what its robot had. */
	int weapon;
	int robotHealth;
	float robotScale;
	/** The body is on; when it may go on, when room is looked for next, when a dead holder's goes. */
	bool on;
	float at;
	float roomAt;
	float deadAt;
	/** The player's max health without it, as TF2 last worked it out, and with it (0 = as it is). */
	int own;
	int max;
	/** The size to get to while it is on, and the one set by us (0.0 = none). */
	float want;
	float size;
	/** The model set by us. */
	char model[64];
	/** The weapon's name while the server log is due its "off" line. */
	char title[96];
	bool log;
}

static TitanBody s_Body[MAXPLAYERS + 1];

/** Map start: the robots' models. */
stock void TitanBody_Precache()
{
	char model[64];
	for (int cls = 1; cls <= 9; cls++)
	{
		TitanBody_Model(cls, false, model, sizeof(model));
		PrecacheModel(model);
		TitanBody_Model(cls, true, model, sizeof(model));
		PrecacheModel(model);
	}
}

/** The player has this Exotic weapon in their hands. `picked`: just taken, so the server log gets its lines. */
stock void TitanBody_Carry(int client, int weapon, const TitanWeaponRobot robot, const char[] title, bool picked)
{
	TitanBody_Forget(client);
	s_Body[client].weapon = EntIndexToEntRef(weapon);
	s_Body[client].robotHealth = robot.health;
	s_Body[client].robotScale = robot.scale;
	s_Body[client].at = GetGameTime() + TITAN_BODY_WAIT;
	s_Body[client].own = 0;
	s_Body[client].log = picked;
	strcopy(s_Body[client].title, sizeof(TitanBody::title), title);
	SDKUnhook(client, SDKHook_PostThinkPost, TitanBody_OnPostThink); // still there when a size had to wait for room
	SDKHook(client, SDKHook_PostThinkPost, TitanBody_OnPostThink);
	SDKHook(client, SDKHook_GetMaxHealth, TitanBody_OnGetMaxHealth);
}

/** The weapon is out of the hands or gone: the player has their own body again, now. */
stock void TitanBody_Forget(int client)
{
	if (client < 1 || client > MaxClients || !TitanBody_Has(client))
	{
		return;
	}
	if (!IsClientInGame(client))
	{
		s_Body[client].on = false;
		s_Body[client].max = 0;
		s_Body[client].size = 0.0;
		s_Body[client].model[0] = '\0';
		s_Body[client].weapon = 0;
		return;
	}
	TitanBody_Rest(client);
	s_Body[client].weapon = 0;
	SDKUnhook(client, SDKHook_GetMaxHealth, TitanBody_OnGetMaxHealth);
	if (s_Body[client].size == 0.0)
	{
		SDKUnhook(client, SDKHook_PostThinkPost, TitanBody_OnPostThink);
	}
}

/** The player has an Exotic weapon in their hands (0 = none: an entity reference never is). */
static stock bool TitanBody_Has(int client)
{
	return s_Body[client].weapon != 0;
}

/** Players fight players here with normal weapons (titan-robotweapons/pvp.sp, #1648). */
static stock bool TitanBody_IsLimited()
{
	ConVar x1000 = FindConVar("tf2x1000_enabled");
	return !Titan_IsMvM() && !(x1000 != null && x1000.BoolValue);
}

public Action TitanBody_OnGetMaxHealth(int client, int &maxhealth)
{
	s_Body[client].own = maxhealth;
	if (s_Body[client].max <= maxhealth)
	{
		return Plugin_Continue;
	}
	maxhealth = s_Body[client].max;
	return Plugin_Changed;
}

public void TitanBody_OnPostThink(int client)
{
	float now = GetGameTime();
	bool alive = IsPlayerAlive(client);
	int weapon = TitanBody_Has(client) ? EntRefToEntIndex(s_Body[client].weapon) : INVALID_ENT_REFERENCE;
	if (!alive && s_Body[client].on)
	{
		if (s_Body[client].deadAt == 0.0)
		{
			s_Body[client].deadAt = now + TITAN_BODY_DEAD;
		}
		if (now < s_Body[client].deadAt)
		{
			return;
		}
	}
	if (!alive || weapon == INVALID_ENT_REFERENCE || GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") != weapon)
	{
		TitanBody_Rest(client);
		s_Body[client].at = now + TITAN_BODY_WAIT;
		if (s_Body[client].size != 0.0 && now >= s_Body[client].roomAt)
		{
			s_Body[client].roomAt = now + TITAN_BODY_RETRY;
			TitanBody_Resize(client, 1.0);
		}
		if (s_Body[client].size == 0.0 && !TitanBody_Has(client))
		{
			SDKUnhook(client, SDKHook_PostThinkPost, TitanBody_OnPostThink);
		}
		return;
	}
	if (!s_Body[client].on)
	{
		if (now >= s_Body[client].at && s_Body[client].own > 0)
		{
			TitanBody_PutOn(client);
		}
		return;
	}
	if (s_Body[client].want != 0.0 && now >= s_Body[client].roomAt)
	{
		s_Body[client].roomAt = now + TITAN_BODY_RETRY;
		if (TitanBody_Resize(client, s_Body[client].want))
		{
			s_Body[client].want = 0.0;
		}
	}
}

static stock void TitanBody_PutOn(int client)
{
	bool limited = TitanBody_IsLimited();
	int own = s_Body[client].own;
	int before = GetClientHealth(client);
	int max = TitanBody_Health(s_Body[client].robotHealth, own, limited);
	s_Body[client].on = true;
	s_Body[client].deadAt = 0.0;
	if (max > own)
	{
		s_Body[client].max = max;
		SetEntityHealth(client, TitanBody_HealthOn(before, own, max));
	}
	float want = TitanBody_Scale(s_Body[client].robotScale, limited);
	s_Body[client].want = TitanBody_Resize(client, want) ? 0.0 : want;
	s_Body[client].roomAt = GetGameTime() + TITAN_BODY_RETRY;
	TitanBody_PutLook(client);
	if (s_Body[client].log)
	{
		LogMessage("weapon body on \"%L\": %s, health %d/%d to %d/%d (robot %d), size %.2f of %.2f (robot %.2f)%s, look %s", client,
			s_Body[client].title, before, own, GetClientHealth(client), max, s_Body[client].robotHealth,
			GetEntPropFloat(client, Prop_Send, "m_flModelScale"), want, s_Body[client].robotScale,
			s_Body[client].want != 0.0 ? " waits for room" : "", s_Body[client].model[0] != '\0' ? s_Body[client].model : "kept");
	}
}

/** The player's own body; a small one may have to wait for room (TitanBody_OnPostThink goes on trying). */
static stock void TitanBody_Rest(int client)
{
	if (!s_Body[client].on)
	{
		return;
	}
	s_Body[client].on = false;
	s_Body[client].deadAt = 0.0;
	s_Body[client].want = 0.0;
	int before = GetClientHealth(client);
	int max = s_Body[client].max;
	s_Body[client].max = 0;
	if (max > 0 && IsPlayerAlive(client))
	{
		SetEntityHealth(client, TitanBody_HealthOff(before, s_Body[client].own, max));
	}
	TitanBody_Resize(client, 1.0);
	TitanBody_TakeLook(client);
	if (s_Body[client].log)
	{
		s_Body[client].log = false;
		LogMessage("weapon body off \"%L\": %s, health %d/%d to %d/%d, size %.2f%s", client, s_Body[client].title,
			before, max > 0 ? max : s_Body[client].own, GetClientHealth(client), s_Body[client].own,
			GetEntPropFloat(client, Prop_Send, "m_flModelScale"), s_Body[client].size != 0.0 ? " waits for room" : "");
	}
}

/* ---------------------------------- size ---------------------------------- */

/** Give the player this size. False when there is no room for it yet; true too when something else decides their size. */
static stock bool TitanBody_Resize(int client, float scale)
{
	float now = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	float ours = s_Body[client].size != 0.0 ? s_Body[client].size : 1.0;
	if (FloatAbs(now - ours) > 0.01 || TF2_IsPlayerInCondition(client, TFCond_HalloweenGiant))
	{
		s_Body[client].size = 0.0;
		return true;
	}
	if (FloatAbs(now - scale) > 0.01)
	{
		if (scale > now && IsPlayerAlive(client) && !TitanBody_Fits(client, scale))
		{
			return false;
		}
		char value[16];
		FormatEx(value, sizeof(value), "%.2f 0", scale);
		SetVariantString(value);
		AcceptEntityInput(client, "SetModelScale"); // the model, its hitboxes and the collision box
		SetEntPropFloat(client, Prop_Send, "m_flModelScale", scale);
	}
	s_Body[client].size = scale == 1.0 ? 0.0 : scale;
	return true;
}

/** A standing player of this size fits where they are; other players move out of the way. */
static stock bool TitanBody_Fits(int client, float scale)
{
	float pos[3], mins[3], maxs[3];
	GetClientAbsOrigin(client, pos);
	pos[2] += 2.0;
	mins[0] = -24.0 * scale;
	mins[1] = -24.0 * scale;
	maxs[0] = 24.0 * scale;
	maxs[1] = 24.0 * scale;
	maxs[2] = 82.0 * scale;
	Handle trace = TR_TraceHullFilterEx(pos, pos, mins, maxs, MASK_PLAYERSOLID, TitanBody_OnRoomTrace);
	bool fits = !TR_DidHit(trace);
	delete trace;
	return fits;
}

public bool TitanBody_OnRoomTrace(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/* ---------------------------------- look ---------------------------------- */

/** The robot of the player's class; their own model and hats come back after. A skin or another model stays. */
static stock void TitanBody_PutLook(int client)
{
	s_Body[client].model[0] = '\0';
	char now[PLATFORM_MAX_PATH], model[64];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", now, sizeof(now));
	if (now[0] != '\0' || GetEntProp(client, Prop_Send, "m_nRenderFX") == TITAN_BODY_SKINNED
		|| !TitanBody_Model(view_as<int>(TF2_GetPlayerClass(client)), s_Body[client].robotScale >= TITAN_BODY_GIANT, model, sizeof(model))
		|| !IsModelPrecached(model))
	{
		return;
	}
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	strcopy(s_Body[client].model, sizeof(TitanBody::model), model);
}

static stock void TitanBody_TakeLook(int client)
{
	if (s_Body[client].model[0] == '\0')
	{
		return;
	}
	char now[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", now, sizeof(now));
	if (StrEqual(now, s_Body[client].model, false))
	{
		SetVariantString("");
		AcceptEntityInput(client, "SetCustomModel");
	}
	s_Body[client].model[0] = '\0';
}
