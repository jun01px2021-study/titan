// titan-robotweapons: a weapon taken off stays off (#1851).
// "Use my own TF2 weapon" is a choice per class and weapon slot, in the Weapons
// menu of !loadout: that slot gets no weapon of the player's Titan loadout
// (loadout.sp) and none of their TF2 loadout (titan-tf2loadout asks
// TitanRobotWeapons_OwnSlots). It counts at once, and what stands there goes: a
// saved robot weapon into the inventory, any other to the ground. A new pick on
// the site for the slot ends it, and so does the menu. It is kept in a cookie
// (clientprefs), so it outlives deaths, maps and reconnects on that server. The
// robot weapon a player takes from the ground afterwards is theirs as always.
//
// Taking a weapon off on the site also puts away the copy in the player's hands:
// a robot weapon they had picked up came back at every resupply before (hold.sp).
// The menu and the chat lines are in own-menu.sp, the rules in own-rules.sp.
//
// Log lines (grep "own weapon"):
//   own weapon: choice kept in the cookie titan_own_weapons|for this map only
//   own weapon: <player> class <1-9> slot <0-2> on|off (menu|new pick on the site)
//   own weapon: <player> put away "<weapon>", slot <0-2> (inventory|ground)

static Cookie s_hOwnCookie;
/* Own_Bit of every class and slot in which the player wants their own weapon. */
static int s_iOwn[MAXPLAYERS + 1];
/* The preset their picks were from last. */
static int s_iOwnPreset[MAXPLAYERS + 1];
/* The slots whose robot weapon is put away in the next frame. */
static int s_iOwnAway[MAXPLAYERS + 1];

void Own_RegisterNatives()
{
	CreateNative("TitanRobotWeapons_OwnSlots", Own_NativeSlots);
	CreateNative("TitanRobotWeapons_OwnMenu", Own_NativeMenu);
	CreateNative("TitanRobotWeapons_PutAway", Own_NativePutAway);
}

void Own_Start()
{
	if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
	{
		s_hOwnCookie = new Cookie("titan_own_weapons", "Weapon slots with your own TF2 weapon", CookieAccess_Private);
	}
	LogMessage("own weapon: choice kept %s", s_hOwnCookie != null ? "in the cookie titan_own_weapons" : "for this map only");
	for (int client = 1; client <= MaxClients; client++)
	{
		Own_Load(client);
	}
}

public void OnClientCookiesCached(int client)
{
	Own_Load(client);
}

static void Own_Load(int client)
{
	if (s_hOwnCookie == null || !Own_IsHuman(client) || !AreClientCookiesCached(client))
	{
		return;
	}
	char value[16];
	s_hOwnCookie.Get(client, value, sizeof(value));
	s_iOwn[client] = StringToInt(value) & OWN_ALL;
}

/** Their cookies can be there before they are in the game. */
static bool Own_IsHuman(int client)
{
	return IsClientConnected(client) && !IsFakeClient(client);
}

/** The player left (a map change too: their cookies come again). */
void Own_Forget(int client)
{
	s_iOwn[client] = 0;
	s_iOwnPreset[client] = 0;
	s_iOwnAway[client] = 0;
	OwnMenu_Forget(client);
}

/** The player wants their own TF2 weapon in `slot` of the class they play. */
bool Own_Has(int client, int slot)
{
	return (s_iOwn[client] & Own_Bit(Own_Class(client), slot)) != 0;
}

int Own_Class(int client)
{
	return view_as<int>(TF2_GetPlayerClass(client));
}

/** Their choices are not here yet: a new one would write over them. */
bool Own_IsLoading(int client)
{
	return s_hOwnCookie != null && !AreClientCookiesCached(client);
}

/** Keep the choice for a class and slot. */
void Own_Set(int client, int classType, int slot, bool own, const char[] why)
{
	int now = Own_With(s_iOwn[client], classType, slot, own);
	if (now == s_iOwn[client])
	{
		return;
	}
	s_iOwn[client] = now;
	OwnMenu_Untell(client, classType);
	if (s_hOwnCookie != null)
	{
		char value[16];
		IntToString(now, value, sizeof(value));
		s_hOwnCookie.Set(client, value);
	}
	LogMessage("own weapon: %L class %d slot %d %s (%s)", client, classType, slot, own ? "on" : "off", why);
}

/* -------------------------------- the site -------------------------------- */

/**
 * The site answered with the player's picks (RobotWeaponItem); `before` is what
 * they had. The copy of a weapon they took off goes from their hands too, and a
 * new pick ends "use my own" for its slot. `known`: there was an answer before.
 */
void Own_OnPicks(int client, ArrayList before, ArrayList now, int preset, bool known)
{
	bool same = known && preset == s_iOwnPreset[client];
	s_iOwnPreset[client] = preset;
	int away = 0;
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		int copy = Hold_Has(client, slot) ? g_Held[TitanFound_At(client, slot)].copy : 0;
		if (copy != 0 && Own_IsTakenOff(same, Own_Lists(before, copy), Own_Lists(now, copy)))
		{
			away |= TitanFound_SlotBit(slot);
		}
	}
	if (away != 0)
	{
		Own_PutAwayLater(client, away);
	}
	RobotWeaponItem item;
	for (int i = 0; i < now.Length; i++)
	{
		now.GetArray(i, item, sizeof(item));
		if (Own_IsNewPick(same, Own_Lists(before, item.copy), true))
		{
			Own_Set(client, item.classType, item.slot, false, "new pick on the site");
		}
	}
}

static bool Own_Lists(ArrayList picks, int copy)
{
	return picks.FindValue(copy, RobotWeaponItem::copy) != -1;
}

/* ------------------------------ putting away ------------------------------ */

/** In the next frame: TF2 is not in the middle of a shot then (as LetGo_DropFrame). */
static void Own_PutAwayLater(int client, int slots)
{
	s_iOwnAway[client] |= slots;
	RequestFrame(Own_AwayFrame, GetClientUserId(client));
}

public void Own_AwayFrame(any userId)
{
	int client = GetClientOfUserId(userId);
	if (!RobotWeapons_IsHuman(client) || s_iOwnAway[client] == 0)
	{
		return;
	}
	int slots = s_iOwnAway[client];
	s_iOwnAway[client] = 0;
	Own_PutAway(client, slots);
}

/**
 * The robot weapons of these slots leave the player, those kept for another
 * class too, and they get their own back. False when one had no room on the
 * ground: they keep that one.
 */
bool Own_PutAway(int client, int slots)
{
	bool all = true;
	int weapons[TITAN_FOUND_SLOTS] = { INVALID_ENT_REFERENCE, ... };
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		if ((slots & TitanFound_SlotBit(slot)) == 0 || !Hold_Has(client, slot) || Hold_IsBreaking(client, slot))
		{
			continue;
		}
		int at = TitanFound_At(client, slot);
		int weapon = Hold_Weapon(client, slot);
		bool saved = Copies_IsSaved(client, g_Held[at].copy);
		char title[96], painted[TITAN_PAINTED_BYTES];
		strcopy(title, sizeof(title), g_Held[at].title);
		TitanRarity_Paint(g_Held[at].rarity, title, painted, sizeof(painted));
		if (saved)
		{
			Hold_ForgetSlot(client, slot);
			Copies_Report(client);
		}
		else if (!Hold_ToGround(client, slot))
		{
			all = false;
			continue;
		}
		if (weapon != -1)
		{
			weapons[slot] = EntIndexToEntRef(weapon);
		}
		Titan_PrintPlain(client, saved ? "You put away %s." : "You dropped %s.", painted);
		LogMessage("own weapon: %L put away \"%s\", slot %d (%s)", client, title, slot, saved ? "inventory" : "ground");
	}
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		int weapon = EntRefToEntIndex(weapons[slot]);
		if (weapon != INVALID_ENT_REFERENCE)
		{
			Hold_Restore(client, weapon, false);
		}
	}
	return all;
}

/* --------------------------------- natives -------------------------------- */

/** TitanRobotWeapons_OwnSlots(client). */
public any Own_NativeSlots(Handle plugin, int params)
{
	int client = GetNativeCell(1);
	return RobotWeapons_IsHuman(client) ? Own_SlotsOf(s_iOwn[client], Own_Class(client)) : 0;
}

/** TitanRobotWeapons_OwnMenu(client). */
public any Own_NativeMenu(Handle plugin, int params)
{
	int client = GetNativeCell(1);
	if (RobotWeapons_IsHuman(client))
	{
		Own_Menu(client);
	}
	return 0;
}

/** TitanRobotWeapons_PutAway(client). */
public any Own_NativePutAway(Handle plugin, int params)
{
	int client = GetNativeCell(1);
	if (!RobotWeapons_IsHuman(client) || !Hold_HasAny(client))
	{
		return false;
	}
	Own_PutAwayLater(client, TitanFound_SlotBit(0) | TitanFound_SlotBit(1) | TitanFound_SlotBit(2));
	return true;
}
