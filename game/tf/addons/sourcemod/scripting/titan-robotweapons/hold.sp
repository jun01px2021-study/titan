// titan-robotweapons: the robot weapon in a player's hands (#894; the drop
// is drop.sp). Picking one up puts it in place of the player's own weapon of
// that slot, made active, with the robot's stats. It wears with use: a shot
// or a hit costs 1 durability (at most one per ROBOTHOLD_USE_GAP seconds, so
// a minigun or flamethrower does not burn through it), and holding it out
// costs 1 every ROBOTHOLD_ACTIVE_SECONDS. The side panel (titan-hud) shows
// its TF2 wear name and the durability left; chat warns at 25% and 10%. At
// zero it breaks: chat and a hint say so and the player gets their own weapon
// back (health kept). Until then it is theirs for the map: a death or a
// resupply gives it back (same class), a class change keeps it for when they
// return. One robot weapon per player at a time.
// TF2's own dropped copy of it (a death, a swap for a weapon on the ground)
// is removed, so there is only ever one. A swap puts the robot weapon itself on
// the ground, and so does letting go of it (letgo.sp, #1468).
// A giant's weapon keeps its giant size while it is out: the hands grow with
// it and go back to the player's own size after (titan/giant-hands, #1422). It
// keeps its giant sounds too, if TF2 has any (titan/giant-sounds, #1520).

#include <titan/giant-hands>
#include <titan/giant-sounds>

#define ROBOTHOLD_USE_GAP         0.25
#define ROBOTHOLD_ACTIVE_SECONDS  5
#define ROBOTHOLD_COPY_RANGE      250.0
#define ROBOTHOLD_COPY_SECONDS    1.5
#define ROBOTHOLD_PANEL_OWNER     "robotweapon"
#define ROBOTHOLD_PANEL_ORDER     150
#define ROBOTHOLD_SOUND_TAKE      "mvm/mvm_bought_upgrade.wav"
#define ROBOTHOLD_SOUND_BREAK     "weapons/sentry_damage1.wav"

static RobotWeaponItem s_Held[MAXPLAYERS + 1];
static int s_iHeldUserId[MAXPLAYERS + 1];
static int s_iHeldWeapon[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static float s_fLastUse[MAXPLAYERS + 1];
static int s_iActiveSeconds[MAXPLAYERS + 1];
/* Where a holder died, so TF2's dropped copy of the weapon goes. */
static float s_fDeathPos[MAXPLAYERS + 1][3];
static float s_fDeathAt[MAXPLAYERS + 1];

void Hold_Start()
{
	HookEvent("post_inventory_application", Hold_OnInventory);
	HookEvent("player_hurt", Hold_OnPlayerHurt);
	HookEvent("player_death", Hold_OnPlayerDeath);
	HookEvent("teamplay_round_start", Hold_OnRoundStart, EventHookMode_PostNoCopy);
	CreateTimer(1.0, Timer_RobotHoldSecond, _, TIMER_REPEAT);
}

void Hold_Precache()
{
	PrecacheSound(ROBOTHOLD_SOUND_TAKE);
	PrecacheSound(ROBOTHOLD_SOUND_BREAK);
	TitanGiantSounds_Precache();
}

/** Map end: robot weapons last one map. */
void Hold_Reset()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		Hold_Forget(client);
	}
}

void Hold_Forget(int client)
{
	TitanHands_Forget(client);
	TitanGiantSounds_Forget(client);
	if (s_iHeldUserId[client] != 0 && g_bHud && client > 0 && IsClientInGame(client))
	{
		TitanHud_ClearPanel(client, ROBOTHOLD_PANEL_OWNER);
	}
	s_Held[client].maxDurability = 0;
	s_iHeldUserId[client] = 0;
	s_iHeldWeapon[client] = INVALID_ENT_REFERENCE;
	s_fDeathAt[client] = 0.0;
}

/** The player holds a robot weapon (checked by user id, so a reused slot is not a holder). */
bool Hold_Has(int client)
{
	return client > 0 && client <= MaxClients && s_Held[client].maxDurability > 0 && IsClientInGame(client)
		&& s_iHeldUserId[client] == GetClientUserId(client);
}

/** The holder's robot weapon entity while they hold it out, else -1. */
static int Hold_ActiveWeapon(int client)
{
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	if (weapon == INVALID_ENT_REFERENCE || !IsPlayerAlive(client)
		|| GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") != weapon)
	{
		return -1;
	}
	return weapon;
}

/**
 * The player takes the weapon on the ground: it moves out of `item`. False when it could not be made
 * (entity limit): it stays on the ground and the next check tries again.
 */
bool Hold_Take(int client, RobotWeaponItem item)
{
	s_Held[client].maxDurability = 0; // the player holds none (CanPick): at most one of who had this slot before
	RobotWeapon_Move(item, s_Held[client]);
	int weapon = Hold_Give(client);
	if (weapon == -1)
	{
		RobotWeapon_Move(s_Held[client], item);
		return false;
	}
	s_iHeldUserId[client] = GetClientUserId(client);
	s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
	s_iActiveSeconds[client] = 0;
	Titan_SwitchToSlot(client, s_Held[client].slot);
	TitanHands_Carry(client, weapon, s_Held[client].scale, true);
	TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, true);

	EmitSoundToAll(ROBOTHOLD_SOUND_TAKE, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name), "\x05");
	Titan_PrintNamed(0, "\x01%s\x01 picked up \x05%s\x01!", name, s_Held[client].title);
	PrintHintText(client, "%s: yours for this map until it wears out.\nShots, hits and time held wear it down.", s_Held[client].title);
	TitanLetGo_Hint(client);
	LogMessage("robot weapon taken by \"%L\": %s, durability %d/%d", client, s_Held[client].title,
		s_Held[client].durability, s_Held[client].maxDurability);
	Hold_Panel(client);
	return true;
}

/** The held weapon with its stats in the player's slot; -1 if it could not be made. */
static int Hold_Give(int client)
{
	if (!g_bAttrib || !Titan_CanSpawnEntity() || !IsPlayerAlive(client))
	{
		return -1;
	}
	int item = CreateEntityByName(s_Held[client].classname);
	if (item <= MaxClients || !IsValidEntity(item))
	{
		return -1;
	}
	char netClass[64];
	GetEntityNetClass(item, netClass, sizeof(netClass));
	SetEntData(item, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), s_Held[client].defindex);
	SetEntData(item, FindSendPropInfo(netClass, "m_bInitialized"), 1);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityLevel"), 100);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityQuality"), 6);
	SetEntProp(item, Prop_Send, "m_bValidatedAttachedEntity", 1);
	DispatchSpawn(item);
	for (int i = 0; i < s_Held[client].attrCount; i++)
	{
		TF2Attrib_SetByDefIndex(item, s_Held[client].attrs[i], s_Held[client].values[i]);
	}
	TF2_RemoveWeaponSlot(client, s_Held[client].slot);
	EquipPlayerWeapon(client, item);
	if (HasEntProp(item, Prop_Send, "m_iPrimaryAmmoType"))
	{
		int type = GetEntProp(item, Prop_Send, "m_iPrimaryAmmoType");
		if (type >= 0)
		{
			GivePlayerAmmo(client, 999, type, true);
		}
	}
	return item;
}

/** The weapon wears by `amount`; it breaks at zero. */
static void Hold_Wear(int client, int amount)
{
	int before = RobotWeapon_Percent(s_Held[client].durability, s_Held[client].maxDurability);
	s_Held[client].durability -= amount;
	if (s_Held[client].durability <= 0)
	{
		// Not now: a shot or a hit can be what wore it out, and TF2 is still
		// firing the weapon. Taking it away mid-shot leaves it with no owner,
		// and the server crashes in CTFWeaponBase::GetSpreadAngles.
		s_Held[client].durability = 0;
		RequestFrame(Hold_BreakFrame, GetClientUserId(client));
		return;
	}
	int after = RobotWeapon_Percent(s_Held[client].durability, s_Held[client].maxDurability);
	int warning = RobotWeapon_WarningCrossed(before, after);
	if (warning != 0)
	{
		Titan_PrintPlain(client, "\x05%s\x01 is at \x07FF6060%d%%\x01 durability%s", s_Held[client].title, after,
			warning == ROBOTWEAPON_WARN_CRITICAL ? " and about to break!" : ".");
	}
	if (after != before)
	{
		Hold_Panel(client);
	}
}

/** Use (a shot or a hit) wears the weapon, at most once per ROBOTHOLD_USE_GAP. */
static void Hold_Use(int client)
{
	float now = GetGameTime();
	if (now - s_fLastUse[client] >= ROBOTHOLD_USE_GAP)
	{
		s_fLastUse[client] = now;
		Hold_Wear(client, 1);
	}
}

/** The frame after the last use: the shot is over, so the weapon can go. */
public void Hold_BreakFrame(any userId)
{
	int client = GetClientOfUserId(userId);
	if (Hold_Has(client) && s_Held[client].durability <= 0)
	{
		Hold_Break(client);
	}
}

/** Durability gone: the weapon breaks and the player gets their own back, health kept. */
static void Hold_Break(int client)
{
	RobotWeaponItem broken;
	Hold_TakeAway(client, broken, true);
	EmitSoundToAll(ROBOTHOLD_SOUND_BREAK, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name), "\x05");
	Titan_PrintNamed(0, "\x01%s\x01's \x05%s\x01 wore out and broke.", name, broken.title);
	PrintHintText(client, "%s broke. Pick up another from a robot!", broken.title);
}

/**
 * The holder's weapon goes into `item`, not onto the ground, and they get their
 * own back (their ammo filled up with `refill`).
 */
void Hold_TakeAway(int client, RobotWeaponItem item, bool refill)
{
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	item.maxDurability = 0;
	RobotWeapon_Move(s_Held[client], item);
	Hold_Forget(client);
	Hold_Restore(client, weapon, refill);
}

/** Give a living player their own loadout back in place of `weapon`, keeping their health (and their ammo, without `refill`). */
static void Hold_Restore(int client, int weapon, bool refill)
{
	if (IsClientInGame(client) && IsPlayerAlive(client) && weapon != INVALID_ENT_REFERENCE
		&& GetEntPropEnt(weapon, Prop_Send, "m_hOwnerEntity") == client)
	{
		TitanLetGo_Restore(client, weapon, refill);
	}
}

/** The player has their robot weapon in their hands and it is not about to break: they can let go of it. */
bool Hold_IsOut(int client)
{
	return Hold_Has(client) && s_Held[client].durability > 0 && Hold_ActiveWeapon(client) != -1;
}

/**
 * The player lets go of the robot weapon in their hands (Hold_IsOut): it lies on
 * the floor under them as it is, and they get their own back. `title` is the
 * weapon's. False when there is no entity room: they keep it.
 */
bool Hold_LetGo(int client, char[] title, int maxlen)
{
	int weapon = Hold_ActiveWeapon(client);
	strcopy(title, maxlen, s_Held[client].title);
	if (!Hold_ToGround(client))
	{
		return false;
	}
	Hold_Restore(client, weapon, false);
	return true;
}

/** The robot weapon goes from the player to the floor under them. */
static bool Hold_ToGround(int client)
{
	float origin[3];
	TitanLetGo_Floor(client, origin);
	if (!Drop_LetGo(client, origin, s_Held[client]))
	{
		return false;
	}
	Hold_Forget(client);
	return true;
}

/** Plugin end: every holder gets their own weapons back. */
void Hold_LoseAll()
{
	RobotWeaponItem gone;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Hold_Has(client))
		{
			Hold_TakeAway(client, gone, true);
		}
	}
}

/** The side panel line: the weapon, its wear and the durability left (only while the class fits). */
static void Hold_Panel(int client)
{
	if (!g_bHud || !Hold_Has(client))
	{
		return;
	}
	if (view_as<int>(TF2_GetPlayerClass(client)) != s_Held[client].classType)
	{
		TitanHud_ClearPanel(client, ROBOTHOLD_PANEL_OWNER);
		return;
	}
	int percent = RobotWeapon_Percent(s_Held[client].durability, s_Held[client].maxDurability);
	char wear[16], text[160];
	RobotWeapon_WearName(percent, wear, sizeof(wear));
	Format(text, sizeof(text), "%s\n%s · %d%% durability\n \n", s_Held[client].title, wear, percent);
	TitanHud_SetPanelLine(client, ROBOTHOLD_PANEL_OWNER, ROBOTHOLD_PANEL_ORDER, text);
}

public void TitanHud_OnPanelRefresh(int client)
{
	Hold_Panel(client);
}

/* --------------------------------- wear --------------------------------- */

public Action TF2_CalcIsAttackCritical(int client, int weapon, char[] weaponname, bool &result)
{
	if (Hold_Has(client) && weapon == EntRefToEntIndex(s_iHeldWeapon[client]))
	{
		Hold_Use(client);
	}
	return Plugin_Continue;
}

public void Hold_OnPlayerHurt(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (Hold_Has(attacker) && attacker != GetClientOfUserId(event.GetInt("userid")) && Hold_ActiveWeapon(attacker) != -1)
	{
		Hold_Use(attacker);
	}
}

/** Holding it out wears it too: 1 every ROBOTHOLD_ACTIVE_SECONDS. */
public Action Timer_RobotHoldSecond(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Hold_Has(client) && Hold_ActiveWeapon(client) != -1 && ++s_iActiveSeconds[client] >= ROBOTHOLD_ACTIVE_SECONDS)
		{
			s_iActiveSeconds[client] = 0;
			Hold_Wear(client, 1);
		}
	}
	return Plugin_Continue;
}

/* ----------------------- respawns, deaths, copies ----------------------- */

/** A resupply or respawn gives the player their own loadout: the robot weapon comes back (same class only). */
public void Hold_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!Hold_Has(client))
	{
		return;
	}
	s_iHeldWeapon[client] = INVALID_ENT_REFERENCE;
	TitanHands_Forget(client);
	TitanGiantSounds_Forget(client);
	Hold_Panel(client);
	if (view_as<int>(TF2_GetPlayerClass(client)) == s_Held[client].classType)
	{
		CreateTimer(0.2, Timer_RobotHoldRegive, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_RobotHoldRegive(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (!Hold_Has(client) || !IsPlayerAlive(client) || view_as<int>(TF2_GetPlayerClass(client)) != s_Held[client].classType)
	{
		return Plugin_Stop;
	}
	int weapon = Hold_Give(client);
	if (weapon != -1)
	{
		s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
		TitanHands_Carry(client, weapon, s_Held[client].scale, false);
		TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, false);
	}
	return Plugin_Stop;
}

public void Hold_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (Hold_Has(victim))
	{
		TitanHands_Rest(victim);
		GetClientAbsOrigin(victim, s_fDeathPos[victim]);
		s_fDeathAt[victim] = GetGameTime();
	}
}

/** A new round: the hands start at the player's own size; they grow again while the weapon is out. */
public void Hold_OnRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		TitanHands_Rest(client);
	}
}

void Hold_OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "tf_dropped_weapon"))
	{
		SDKHook(entity, SDKHook_SpawnPost, Hold_OnDroppedSpawn);
	}
}

public void Hold_OnDroppedSpawn(int entity)
{
	RequestFrame(Hold_CheckDropped, EntIndexToEntRef(entity));
}

/**
 * TF2's dropped copy of a robot weapon (its holder died or swapped it away near
 * here) goes. After a swap the robot weapon itself lies there instead.
 */
public void Hold_CheckDropped(any ref)
{
	int entity = EntRefToEntIndex(ref);
	if (entity == INVALID_ENT_REFERENCE || !HasEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
	{
		return;
	}
	int defindex = GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
	float pos[3], at[3];
	GetEntPropVector(entity, Prop_Send, "m_vecOrigin", pos);
	float now = GetGameTime();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Hold_Has(client) || s_Held[client].defindex != defindex)
		{
			continue;
		}
		bool died = s_fDeathAt[client] > 0.0 && now - s_fDeathAt[client] <= ROBOTHOLD_COPY_SECONDS
			&& GetVectorDistance(pos, s_fDeathPos[client]) <= ROBOTHOLD_COPY_RANGE;
		int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
		bool swapped = IsPlayerAlive(client) && (weapon == INVALID_ENT_REFERENCE || GetEntPropEnt(weapon, Prop_Send, "m_hOwnerEntity") != client);
		GetClientAbsOrigin(client, at);
		if (died || (swapped && GetVectorDistance(pos, at) <= ROBOTHOLD_COPY_RANGE))
		{
			RemoveEntity(entity);
			if (!died && s_iHeldWeapon[client] != INVALID_ENT_REFERENCE && s_Held[client].durability > 0)
			{
				Hold_ToGround(client);
			}
			return;
		}
	}
}
