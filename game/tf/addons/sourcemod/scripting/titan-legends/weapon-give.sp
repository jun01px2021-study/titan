// titan-legends: a legend's signature weapon is made for the player who holds it
// (weapon-hold.sp), with its stats, x1000 (#1601) and MvM upgrades (#1647), and
// made again after TF2 gave them their own loadout. Also what a drop of it is
// (weapon-drop.sp): its stats and its name.

/** After TF2 gave the player their own loadout; titan-robotweapons is earlier (0.15 s). */
#define WEAPONHOLD_REGIVE_DELAY 0.2

static Handle s_hRegive[MAXPLAYERS + 1];
/* The timer that waits must not fill the player's ammo. */
static bool s_bLimit[MAXPLAYERS + 1];

/* ------------------------------ giving them ------------------------------- */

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
	return TitanFound_IsSlot(spec.slot);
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
int WeaponHold_Give(int client, const LegendWeaponItem held, LegendWeaponSpec spec)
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

/* ----------------------------- after a resupply ---------------------------- */

/** A spawn or resupply gives the player their own loadout: the legend weapons come back (same class only). */
public void WeaponHold_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (WeaponHold_IsHolder(client))
	{
		WeaponHold_Schedule(client, TitanAmmo_IsKept(client));
	}
	else
	{
		TitanAmmo_ForgetKept(client); // nothing of ours comes back with those rounds
	}
}

/** titan-mvm refunded the player's upgrades: the weapons again, new ones without them, with no free ammo. */
public void TitanMvm_OnUpgradesRefunded(int client)
{
	if (WeaponHold_IsHolder(client))
	{
		WeaponHold_Schedule(client, true);
	}
}

/** `limit`: no free ammo. */
static void WeaponHold_Schedule(int client, bool limit)
{
	WeaponHold_ForgetEntities(client);
	delete s_hRegive[client];
	s_bLimit[client] = limit;
	s_hRegive[client] = CreateTimer(WEAPONHOLD_REGIVE_DELAY, Timer_WeaponHoldRegive, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_WeaponHoldRegive(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0)
	{
		return Plugin_Stop; // WeaponGive_Stop ended this one
	}
	s_hRegive[client] = null;
	if (!WeaponHold_IsHolder(client) || !IsPlayerAlive(client))
	{
		TitanAmmo_ForgetKept(client);
		return Plugin_Stop;
	}
	TitanAmmo ammo;
	TitanAmmo_Save(client, ammo);
	int out = -1;
	int active = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		if (active != -1 && GetPlayerWeaponSlot(client, slot) == active)
		{
			out = slot;
		}
	}
	WeaponHold_GiveBack(client);
	if (s_bLimit[client])
	{
		TitanAmmo_Given(client, ammo);
	}
	if (out != -1 && GetPlayerWeaponSlot(client, out) != active)
	{
		Titan_SwitchToSlot(client, out);
	}
	WeaponHold_Carry(client, false);
	WeaponHold_CarryPowers(client, false);
	return Plugin_Stop;
}

/** Nothing comes back to the player any more. */
void WeaponGive_Stop(int client)
{
	delete s_hRegive[client];
	TitanAmmo_ForgetKept(client);
}

/** Map end: SourceMod ends the timers itself. */
void WeaponGive_MapEnd(int client)
{
	s_hRegive[client] = null;
}
