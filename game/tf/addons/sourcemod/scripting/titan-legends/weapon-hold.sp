// titan-legends: who holds a legend's signature weapon (#863; the drop itself
// is weapon-drop.sp, the key weapon-pickup.sp). The player who picks it up gets
// the weapon with the stats it had on the legend (weapon-drop.sp) in place of
// their own of that slot (boots, shield or backpack included, no other slot,
// #1348), made active. They keep it until they die, change class or the round ends (on
// Machine Attacks: the wave); a resupply locker gives their own loadout, so
// the legend weapon comes back right after. The MvM upgrades of the slot work on
// it too (titan/mvm-upgrades, #1647). TF2's own dropped copy of the
// weapon (a death, a feign death, a swap for a weapon on the ground) and of
// the legend robot's weapon is removed, so there is only ever one. A swap puts
// the legend weapon itself on the ground, and so does letting go of it
// (weapon-letgo.sp, #1468).
// While it is out it has the size it had on the legend: the hands grow with it
// and go back to the player's own size after (titan/giant-hands, #1422). It
// keeps its giant sounds too, if TF2 has any (titan/giant-sounds, #1520). A Mythic
// or Exotic one gives the Legend's powers meanwhile (titan/weapon-powers, #1657),
// an Exotic one its health, size and look too (titan/weapon-body).

#include <titan/giant-hands>
#include <titan/giant-sounds>
#include <titan/letgo>
#include <titan/weapon-powers>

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
	TitanBody_Precache();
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
	TitanPowers_Forget(client);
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
 * The player, who holds no legend weapon now, takes this one (it moves out of
 * `item`): it replaces their own, with the legend's stats, and chat says who
 * took it. False when it could not be made (entity limit): it stays in `item`.
 */
bool WeaponHold_Take(int client, LegendWeaponItem item)
{
	TitanAmmo ammo;
	TitanAmmo_Save(client, ammo);
	LegendWeaponSpec spec;
	int weapon = WeaponHold_Give(client, item, spec);
	if (weapon == -1)
	{
		return false;
	}
	s_Held[client].defindex = 0; // at most one of who had this slot before
	LegendWeapon_Move(item, s_Held[client]);
	s_iHeldUserId[client] = GetClientUserId(client);
	s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
	if (s_Held[client].used)
	{
		// No free rounds by dropping a weapon and taking it again.
		ammo.clip[spec.slot] = s_Held[client].clip;
		TitanAmmo_Limit(client, ammo);
		s_Held[client].used = false;
	}
	Titan_SwitchToSlot(client, spec.slot);
	TitanHands_Carry(client, weapon, s_Held[client].scale, true);
	TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, true);
	WeaponHold_CarryPowers(client, true);

	EmitSoundToAll(WEAPONHOLD_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES], painted[TITAN_PAINTED_BYTES];
	TitanChat_StyledName(client, name, sizeof(name), "\x05");
	TitanRarity_Paint(s_Held[client].rarity, s_Held[client].title, painted, sizeof(painted));
	Titan_PrintNamed(0, "\x01%s\x01 picked up %s!", name, painted);
	PrintHintText(client, "Legend weapon: the very stats it had on the Legend.\nYours until you die, change class or the round ends.");
	TitanLetGo_Hint(client);
	RequestFrame(WeaponNames_Frame, GetClientUserId(client));
	char tier[8], rarity[16];
	TitanFound_TierName(s_Held[client].tier, tier, sizeof(tier));
	TitanRarity_Name(s_Held[client].rarity, rarity, sizeof(rarity));
	LogMessage("legend weapon taken by \"%L\": item %d, %s, tier %s, rarity %s", client, s_Held[client].defindex, s_Held[client].title,
		tier, rarity);
	WeaponPickup_Keep(client, s_Held[client], true);
	return true;
}

/** The weapon as it is made for its class. False when no player can hold it (or tf_econ_data is missing). */
bool WeaponHold_Spec(const LegendWeaponItem item, LegendWeaponSpec spec)
{
	TFClassType cls = view_as<TFClassType>(item.classType);
	if (!g_bEcon || !TF2Econ_GetItemClassName(item.defindex, spec.classname, sizeof(LegendWeaponSpec::classname))
		|| !TF2Econ_TranslateWeaponEntForClass(spec.classname, sizeof(LegendWeaponSpec::classname), cls)
		|| !LegendWeapon_IsHoldable(spec.classname))
	{
		return false;
	}
	spec.slot = Legends_WeaponSlot(item.classType, TF2Econ_GetItemLoadoutSlot(item.defindex, cls));
	return spec.slot != -1;
}

/** The very stats the weapon had on the Legend, and the powers its tier gives. */
static void WeaponHold_OwnStats(int item, const LegendWeaponItem held)
{
	for (int i = 0; i < held.attrCount; i++)
	{
		TF2Attrib_SetByDefIndex(item, held.attrs[i], held.values[i]);
	}
	TitanPowers_Put(item, held.defindex, held.tier, held.robot);
}

/** The legend's weapon with its stats in the player's slot; -1 if it could not be made. */
static int WeaponHold_Give(int client, const LegendWeaponItem held, LegendWeaponSpec spec)
{
	if (!g_bAttrib || !Titan_CanSpawnEntity() || !IsPlayerAlive(client) || !WeaponHold_Spec(held, spec))
	{
		return -1;
	}
	int item = CreateEntityByName(spec.classname);
	if (item <= MaxClients || !IsValidEntity(item))
	{
		return -1;
	}
	char netClass[64];
	GetEntityNetClass(item, netClass, sizeof(netClass));
	SetEntData(item, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), held.defindex);
	SetEntData(item, FindSendPropInfo(netClass, "m_bInitialized"), 1);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityLevel"), 100);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityQuality"), 5);
	SetEntProp(item, Prop_Send, "m_bValidatedAttachedEntity", 1);
	DispatchSpawn(item);
	WeaponHold_OwnStats(item, held);

	TitanFound_ClearSlot(client, spec.slot);
	EquipPlayerWeapon(client, item);
	// TF2 may have put upgrades bought for this item number on it already (a resupply, #1647). Back to its own
	// stats, so TitanMvm_Carry puts each on once: twice went over TF2's limit, and that part was paid back.
	TF2Attrib_RemoveAll(item);
	WeaponHold_OwnStats(item, held);
	TitanX1000_Boost(client, item);   // #1601
	TitanMvm_Carry(client, item);     // #1647, on top of all its own stats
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

/** The legend weapon in the player's hands gives its powers, any other weapon does not. `picked`: just taken. */
void WeaponHold_CarryPowers(int client, bool picked)
{
	TitanPowers_Carry(client, WeaponHold_IsOut(client) ? EntRefToEntIndex(s_iHeldWeapon[client]) : -1,
		s_Held[client].tier, s_Held[client].robot, s_Held[client].title, picked);
}

/** The legend weapon in the player's hands goes into `item` too (WeaponHold_IsOut); false when it is not out. */
bool WeaponHold_Out(int client, LegendWeaponItem item)
{
	if (!WeaponHold_IsOut(client))
	{
		return false;
	}
	item = s_Held[client];
	return true;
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

/**
 * The player's legend weapon, in their hands or not, goes to the floor under
 * them and they have their own again. True when they hold none now, false when
 * there is no entity room: they keep it.
 */
bool WeaponHold_DropHeld(int client)
{
	if (!WeaponHold_IsHolder(client))
	{
		return true;
	}
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	if (!WeaponHold_ToGround(client))
	{
		return false;
	}
	if (IsPlayerAlive(client) && weapon != INVALID_ENT_REFERENCE && GetEntPropEnt(weapon, Prop_Send, "m_hOwnerEntity") == client)
	{
		TitanLetGo_Restore(client, weapon, false);
	}
	return true;
}

/** The legend weapon goes from the player to the floor under them, with the rounds left in it. */
static bool WeaponHold_ToGround(int client)
{
	int weapon = EntRefToEntIndex(s_iHeldWeapon[client]);
	s_Held[client].used = weapon != INVALID_ENT_REFERENCE;
	s_Held[client].clip = TitanAmmo_Clip(weapon);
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
	TitanPowers_Forget(client);
	CreateTimer(0.2, Timer_WeaponHoldRegive, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

/** titan-mvm refunded the player's upgrades: the weapon again, a new one without them, with no free ammo. */
public void TitanMvm_OnUpgradesRefunded(int client)
{
	if (WeaponHold_IsHolder(client))
	{
		CreateTimer(0.2, Timer_WeaponHoldRefunded, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_WeaponHoldRefunded(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (WeaponHold_IsHolder(client) && IsPlayerAlive(client))
	{
		TitanAmmo ammo;
		TitanAmmo_Save(client, ammo);
		Timer_WeaponHoldRegive(null, userId);
		TitanAmmo_Limit(client, ammo);
	}
	return Plugin_Stop;
}

public Action Timer_WeaponHoldRegive(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (!WeaponHold_IsHolder(client) || !IsPlayerAlive(client)
		|| view_as<int>(TF2_GetPlayerClass(client)) != s_Held[client].classType)
	{
		return Plugin_Stop;
	}
	int active = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	LegendWeaponSpec spec;
	bool known = WeaponHold_Spec(s_Held[client], spec);
	bool out = known && active != -1 && GetPlayerWeaponSlot(client, spec.slot) == active;
	int weapon = WeaponHold_Give(client, s_Held[client], spec);
	if (weapon != -1)
	{
		s_iHeldWeapon[client] = EntIndexToEntRef(weapon);
		if (out)
		{
			Titan_SwitchToSlot(client, spec.slot);
		}
		WeaponHold_CarryPowers(client, false);
		TitanHands_Carry(client, weapon, s_Held[client].scale, false);
		TitanGiantSounds_Carry(client, weapon, s_Held[client].defindex, s_Held[client].scale, false);
		WeaponPickup_Keep(client, s_Held[client], false);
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

/** Its name in chat, on the screen and in the inventory: "Legend V · Leeroy's Huntsman". */
void WeaponHold_Title(const Legend legend, LegendWeaponItem item)
{
	char owner[96], kind[32];
	LegendWeaponSpec spec;
	WeaponHold_Spec(item, spec);
	TitanFound_KindName(spec.classname, kind, sizeof(kind));
	Legends_Title(legend, owner, sizeof(owner));
	TitanFound_Title(owner, kind, item.title, sizeof(LegendWeaponItem::title));
}

/** The stats of `item`: those of the same weapon on `robot`, else the fixed ones (LegendWeapon_Stats). */
void WeaponHold_FillStats(int robot, LegendWeaponItem item)
{
	int count = -1;
	for (int slot = 0; robot != 0 && slot <= 2 && count < 0; slot++)
	{
		int weapon = GetPlayerWeaponSlot(robot, slot);
		if (weapon > MaxClients && Titan_GetWeaponIndex(weapon) == item.defindex)
		{
			count = TitanFound_ReadStats(weapon, item.attrs, item.values, TITAN_FOUND_ATTRS_MAX - 2);
		}
	}
	LegendWeaponSpec spec;
	if (count < 0 && WeaponHold_Spec(item, spec))
	{
		count = LegendWeapon_Stats(item.power == LegendPower_ArrowVolley, StrEqual(spec.classname, "tf_weapon_medigun"),
			item.attrs, item.values, TITAN_FOUND_ATTRS_MAX - 2);
	}
	item.attrCount = TitanFound_AddLook(item.attrs, item.values, count < 0 ? 0 : count, TITAN_FOUND_ATTRS_MAX, 1); // team shine
}
