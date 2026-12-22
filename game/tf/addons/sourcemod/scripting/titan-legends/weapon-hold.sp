// titan-legends: who holds a legend's signature weapon (#863; the drop itself
// is weapon-drop.sp). The player who picks it up gets the weapon with the
// legend's boosted stats (LegendWeapon_Stats) in place of their own, made
// active. They keep it until they die, change class or the round ends (on
// Machine Attacks: the wave); a resupply locker gives their own loadout, so
// the legend weapon comes back right after. TF2's own dropped copy of the
// weapon (a death, a feign death, a swap for a weapon on the ground) and of
// the legend robot's weapon is removed, so there is only ever one. A swap puts
// the legend weapon itself on the ground, and so does letting go of it
// (weapon-letgo.sp, #1468).
// While it is out it has the size it had on the legend: the hands grow with it
// and go back to the player's own size after (titan/giant-hands, #1422). It
// keeps its giant sounds too, if TF2 has any (titan/giant-sounds, #1520).

#include <titan/giant-hands>
#include <titan/giant-sounds>
#include <titan/letgo>

/** TF2's own dropped copy within this range and time of a death or swap goes. */
#define WEAPONHOLD_COPY_RANGE    250.0
#define WEAPONHOLD_COPY_SECONDS  1.5
#define WEAPONHOLD_RECENT_MAX    8
#define WEAPONHOLD_SOUND         "mvm/mvm_bought_upgrade.wav"

/* Who holds which legend weapon (defindex 0 = none); checked by user id, so a reused slot is not a holder. */
static LegendWeaponItem s_Held[MAXPLAYERS + 1];
static int s_iHeldUserId[MAXPLAYERS + 1];
static int s_iHeldWeapon[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };

/* Deaths whose TF2 dropped-weapon copy must go (defindex 0 = any weapon). */
static float s_fRecentPos[WEAPONHOLD_RECENT_MAX][3];
static float s_fRecentAt[WEAPONHOLD_RECENT_MAX];
static int s_iRecentDefindex[WEAPONHOLD_RECENT_MAX];
static int s_iRecentNext;

void WeaponHold_Start()
{
	HookEvent("post_inventory_application", WeaponHold_OnInventory);
}

void WeaponHold_Precache()
{
	PrecacheSound(WEAPONHOLD_SOUND);
	TitanGiantSounds_Precache();
}

/** Map end: the map change frees the weapons and timers. */
void WeaponHold_Reset()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		WeaponHold_Forget(client);
	}
	for (int i = 0; i < WEAPONHOLD_RECENT_MAX; i++)
	{
		s_fRecentAt[i] = 0.0;
	}
}

void WeaponHold_OnDisconnect(int client)
{
	WeaponHold_Forget(client);
}

static void WeaponHold_Forget(int client)
{
	TitanHands_Forget(client);
	TitanGiantSounds_Forget(client);
	s_Held[client].defindex = 0;
	s_iHeldUserId[client] = 0;
	s_iHeldWeapon[client] = INVALID_ENT_REFERENCE;
}

bool WeaponHold_IsHolder(int client)
{
	return client > 0 && client <= MaxClients && s_Held[client].defindex > 0 && IsClientInGame(client)
		&& s_iHeldUserId[client] == GetClientUserId(client);
}

/**
 * The player takes the weapon on the ground (it moves out of `item`): it replaces their own, with the
 * legend's stats, and chat says who took it. False when it could not be made
 * (entity limit): it stays on the ground and the next check tries again.
 */
bool WeaponHold_Take(int client, LegendWeaponItem item)
{
	int weapon = WeaponHold_Give(client, item.defindex, item.classType, item.power);
	if (weapon == -1)
	{
		return false;
	}
	s_Held[client].defindex = 0; // at most one of who had this slot before
	LegendWeapon_Move(item, s_Held[client]);
	s_iHeldUserId[client] = GetClientUserId(client);
	s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
	TitanHands_Carry(client, weapon, s_Held[client].scale, true);
	TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, true);

	EmitSoundToAll(WEAPONHOLD_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name), "\x05");
	Titan_PrintNamed(0, "\x01%s\x01 picked up the weapon of \x07%s%s\x01!", name, s_Held[client].color, s_Held[client].title);
	PrintHintText(client, "Legend weapon: +50 percent damage, faster fire and reload, bigger clip.\nYours until you die, change class or the round ends.");
	TitanLetGo_Hint(client);
	LogMessage("legend weapon taken by \"%L\": item %d of %s", client, s_Held[client].defindex, s_Held[client].title);
	return true;
}

/** The legend's weapon with its stats in the player's slot, active; -1 if it could not be made. */
static int WeaponHold_Give(int client, int defindex, int classType, int power)
{
	if (!g_bEcon || !g_bAttrib || !Titan_CanSpawnEntity() || !IsPlayerAlive(client))
	{
		return -1;
	}
	TFClassType cls = view_as<TFClassType>(classType);
	char classname[64];
	if (!TF2Econ_GetItemClassName(defindex, classname, sizeof(classname))
		|| !TF2Econ_TranslateWeaponEntForClass(classname, sizeof(classname), cls)
		|| !LegendWeapon_IsHoldable(classname))
	{
		return -1;
	}
	int slot = Legends_WeaponSlot(classType, TF2Econ_GetItemLoadoutSlot(defindex, cls));
	if (slot == -1)
	{
		return -1;
	}
	int item = CreateEntityByName(classname);
	if (item <= MaxClients || !IsValidEntity(item))
	{
		return -1;
	}
	char netClass[64];
	GetEntityNetClass(item, netClass, sizeof(netClass));
	SetEntData(item, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), defindex);
	SetEntData(item, FindSendPropInfo(netClass, "m_bInitialized"), 1);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityLevel"), 100);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityQuality"), 5);
	SetEntProp(item, Prop_Send, "m_bValidatedAttachedEntity", 1);
	DispatchSpawn(item);

	int attrs[LEGEND_WEAPON_STATS_MAX];
	float values[LEGEND_WEAPON_STATS_MAX];
	int count = LegendWeapon_Stats(power == LegendPower_ArrowVolley, StrEqual(classname, "tf_weapon_medigun"), attrs, values, sizeof(attrs));
	for (int i = 0; i < count; i++)
	{
		TF2Attrib_SetByDefIndex(item, attrs[i], values[i]);
	}

	TF2_RemoveWeaponSlot(client, slot);
	EquipPlayerWeapon(client, item);
	if (HasEntProp(item, Prop_Send, "m_iPrimaryAmmoType"))
	{
		int type = GetEntProp(item, Prop_Send, "m_iPrimaryAmmoType");
		if (type >= 0)
		{
			GivePlayerAmmo(client, 999, type, true);
		}
	}
	Titan_SwitchToSlot(client, slot);
	return item;
}

/**
 * The holder's weapon goes into `item`, not onto the ground, and a living
 * player gets their own back (their ammo filled up with `refill`).
 */
void WeaponHold_TakeAway(int client, LegendWeaponItem item, bool refill)
{
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	item.defindex = 0;
	LegendWeapon_Move(s_Held[client], item);
	WeaponHold_Forget(client);
	if (IsPlayerAlive(client) && weapon != INVALID_ENT_REFERENCE && GetEntPropEnt(weapon, Prop_Send, "m_hOwnerEntity") == client)
	{
		TitanLetGo_Restore(client, weapon, refill);
	}
}

/** The player has their legend weapon in their hands: they can let go of it. */
bool WeaponHold_IsOut(int client)
{
	int weapon = WeaponHold_IsHolder(client) && IsPlayerAlive(client) ? EntRefToEntIndex(s_iHeldWeapon[client]) : INVALID_ENT_REFERENCE;
	return weapon != INVALID_ENT_REFERENCE && GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == weapon;
}

/**
 * The player lets go of the legend weapon in their hands (WeaponHold_IsOut): it
 * lies on the floor under them as it is, and they get their own back. False
 * when there is no entity room: they keep it.
 */
bool WeaponHold_LetGo(int client)
{
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	if (!WeaponHold_ToGround(client))
	{
		return false;
	}
	TitanLetGo_Restore(client, weapon, false);
	return true;
}

/** The legend weapon goes from the player to the floor under them. */
static bool WeaponHold_ToGround(int client)
{
	float origin[3];
	TitanLetGo_Floor(client, origin);
	if (!WeaponDrop_LetGo(client, origin, s_Held[client]))
	{
		return false;
	}
	WeaponHold_Forget(client);
	return true;
}

/** Round or wave over, or the plugin unloads: every holder gets their own weapons back. */
void WeaponHold_LoseAll()
{
	LegendWeaponItem gone;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (WeaponHold_IsHolder(client))
		{
			WeaponHold_TakeAway(client, gone, true);
		}
	}
}

/** A holder died (player_death, before the game drops their weapon): it is gone, and so is TF2's copy. */
void WeaponHold_OnDeath(int victim, const float origin[3], bool feign)
{
	if (!WeaponHold_IsHolder(victim))
	{
		return;
	}
	WeaponHold_Remember(origin, s_Held[victim].defindex);
	if (!feign) // a feign death keeps it
	{
		WeaponHold_Forget(victim);
	}
}

/** A resupply gives the player their own loadout: the legend weapon comes back (same class only). */
public void WeaponHold_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!WeaponHold_IsHolder(client))
	{
		return;
	}
	if (view_as<int>(TF2_GetPlayerClass(client)) != s_Held[client].classType)
	{
		WeaponHold_Forget(client); // a new class: the legend weapon is gone
		return;
	}
	TitanHands_Forget(client);
	TitanGiantSounds_Forget(client);
	CreateTimer(0.2, Timer_WeaponHoldRegive, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_WeaponHoldRegive(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (!WeaponHold_IsHolder(client) || !IsPlayerAlive(client)
		|| view_as<int>(TF2_GetPlayerClass(client)) != s_Held[client].classType)
	{
		return Plugin_Stop;
	}
	int weapon = WeaponHold_Give(client, s_Held[client].defindex, s_Held[client].classType, s_Held[client].power);
	if (weapon != -1)
	{
		s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
		TitanHands_Carry(client, weapon, s_Held[client].scale, false);
		TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, false);
	}
	return Plugin_Stop;
}

/* -------------------- TF2's dropped copies of the weapon -------------------- */

/** TF2's dropped weapon at `pos` in the next moments goes (defindex 0 = any: the legend robot's). */
void WeaponHold_Remember(const float pos[3], int defindex)
{
	int i = s_iRecentNext;
	s_iRecentNext = (s_iRecentNext + 1) % WEAPONHOLD_RECENT_MAX;
	s_fRecentPos[i][0] = pos[0];
	s_fRecentPos[i][1] = pos[1];
	s_fRecentPos[i][2] = pos[2];
	s_fRecentAt[i] = GetGameTime();
	s_iRecentDefindex[i] = defindex;
}

void WeaponHold_OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "tf_dropped_weapon"))
	{
		SDKHook(entity, SDKHook_SpawnPost, WeaponHold_OnDroppedSpawn);
	}
}

public void WeaponHold_OnDroppedSpawn(int entity)
{
	RequestFrame(WeaponHold_CheckDropped, EntIndexToEntRef(entity));
}

/** A dropped weapon from a legend's death, or a copy of a legend weapon, goes. */
public void WeaponHold_CheckDropped(any ref)
{
	int entity = EntRefToEntIndex(ref);
	if (entity == INVALID_ENT_REFERENCE || !HasEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
	{
		return;
	}
	int defindex = GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
	float pos[3];
	GetEntPropVector(entity, Prop_Send, "m_vecOrigin", pos);
	float now = GetGameTime();
	for (int i = 0; i < WEAPONHOLD_RECENT_MAX; i++)
	{
		if (s_fRecentAt[i] > 0.0 && now - s_fRecentAt[i] <= WEAPONHOLD_COPY_SECONDS
			&& (s_iRecentDefindex[i] == 0 || s_iRecentDefindex[i] == defindex)
			&& GetVectorDistance(pos, s_fRecentPos[i]) <= WEAPONHOLD_COPY_RANGE)
		{
			RemoveEntity(entity);
			return;
		}
	}
	// A holder who swapped the legend weapon for one on the ground: the copy goes, the weapon itself lies there.
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!WeaponHold_IsHolder(client) || s_Held[client].defindex != defindex)
		{
			continue;
		}
		int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
		if (weapon != INVALID_ENT_REFERENCE && GetEntPropEnt(weapon, Prop_Send, "m_hOwnerEntity") == client)
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		if (GetVectorDistance(pos, at) <= WEAPONHOLD_COPY_RANGE)
		{
			RemoveEntity(entity);
			if (!WeaponHold_ToGround(client))
			{
				WeaponHold_Forget(client);
			}
			return;
		}
	}
}
