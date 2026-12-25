// titan-mvm, own upgrade lists on Machine Attacks (#1675): each player's list, the signs and the station's commands.
// Used by upgrade-lists.sp, which has the explanation.

static int s_iUpBuyPlace;         // the station command that runs now: place in the list, in the pool, slot, count, cash
static int s_iUpBuyPool = -1;
static int s_iUpBuySlot;
static int s_iUpBuyCount;
static int s_iUpBuyCash;
static float s_fUpLate[MAXPLAYERS + 1]; // a Scout's list comes at this time

/* ------------------------------ the players ------------------------------- */

int UpLists_ListOf(int client)
{
	return g_UpPlayer[client].list == -1 ? g_iUpStart : g_UpPlayer[client].list;
}

public void UpLists_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (g_bUpOn && client > 0)
	{
		UpLists_Spawned(client);
	}
}

void UpLists_Spawned(int client)
{
	int class = view_as<int>(TF2_GetPlayerClass(client));
	if (Upgrade_IsBot(client) || class < 1 || TF2_GetClientTeam(client) != TFTeam_Red)
	{
		return;
	}
	g_UpPlayer[client].open = false; // a spawn closes the screen
	bool joined = g_UpPlayer[client].class == 0;
	if (joined)
	{
		bool back = UpLists_Back(client);
		if (!back)
		{
			g_UpPlayer[client].list = UpPure_AfterClass(g_hUpAll, class, g_iUpStart);
			g_UpPlayer[client].class = class;
			if (UpLists_Late(client, g_UpPlayer[client].list, joined))
			{
				return;
			}
			UpLists_Tell(client);
			UpLists_Log(client, "join");
			return;
		}
		if (g_UpPlayer[client].class == class)
		{
			if (UpLists_Late(client, g_UpPlayer[client].list, joined))
			{
				return;
			}
			UpLists_Tell(client);
			UpLists_Log(client, "reconnect");
			return;
		}
	}
	if (g_UpPlayer[client].class != class)
	{
		g_UpPlayer[client].class = class;
		int list = UpPure_AfterClass(g_hUpAll, class, g_iUpStart);
		if (!UpLists_Late(client, list, joined))
		{
			UpLists_Give(client, list, "class change");
		}
	}
	else if (g_UpPlayer[client].next != -1 && GetGameTime() >= s_fUpLate[client])
	{
		UpLists_Give(client, g_UpPlayer[client].next, "screen closed");
	}
}

/**
 * A Scout's game can hang for minutes right after the spawn, on the maps with extended upgrades only (#2073). It is
 * not proven that it hangs on reading this list, so the list comes some seconds later: the "[Drop]" line of
 * titan-server shows if the hang moves with it. Until then the player keeps the list their game has: after a join
 * TF2's own, after a class change the one of the class before.
 */
static bool UpLists_Late(int client, int list, bool joined)
{
	s_fUpLate[client] = 0.0;
	if (!g_bUpExt || TF2_GetPlayerClass(client) != TFClass_Scout)
	{
		return false;
	}
	if (joined)
	{
		g_UpPlayer[client].list = g_iUpStart;
	}
	g_UpPlayer[client].next = list;
	s_fUpLate[client] = GetGameTime() + UPLISTS_LATE;
	CreateTimer(UPLISTS_LATE, UpLists_LateOver, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	char steamid[32], name[16];
	AutoUpgrade_SteamId(client, steamid, sizeof(steamid));
	UpPure_KindName(g_hUpAll.Get(list, UpList::kind), name, sizeof(name));
	LogMessage("upgrade lists: %s %s gets the %s list in %d s", steamid,
		g_AutoClassNames[view_as<int>(TFClass_Scout)], name, RoundToFloor(UPLISTS_LATE));
	return true;
}

public Action UpLists_LateOver(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	// A second pick of Scout starts a wait of its own, and closing the station can give the list sooner.
	if (client > 0 && g_bUpExt && g_UpPlayer[client].next != -1 && s_fUpLate[client] != 0.0
		&& GetGameTime() >= s_fUpLate[client] - 0.5)
	{
		UpLists_Give(client, g_UpPlayer[client].next, "10 s after the spawn");
	}
	return Plugin_Stop;
}

/** The list a player had before they left this map. */
static bool UpLists_Back(int client)
{
	int account = GetSteamAccountID(client);
	int at = account == 0 ? -1 : g_hUpKept.FindValue(account, UpKept::account);
	if (at == -1)
	{
		return false;
	}
	g_UpPlayer[client].list = g_hUpKept.Get(at, UpKept::list);
	g_UpPlayer[client].class = g_hUpKept.Get(at, UpKept::class);
	g_hUpKept.Erase(at);
	return true;
}

void UpLists_OnDisconnect(int client)
{
	UpKept kept;
	kept.account = g_bUpOn && g_UpPlayer[client].class != 0 && !IsFakeClient(client) ? GetSteamAccountID(client) : 0;
	if (kept.account != 0)
	{
		kept.list = g_UpPlayer[client].next == -1 ? g_UpPlayer[client].list : g_UpPlayer[client].next;
		kept.class = g_UpPlayer[client].class;
		g_hUpKept.PushArray(kept, sizeof(kept));
	}
	UpLists_Forget(client);
}

/** Gives a player a list, or lets it wait until they close the station's screen. */
static void UpLists_Give(int client, int list, const char[] why)
{
	char name[16];
	UpPure_KindName(g_hUpAll.Get(list, UpList::kind), name, sizeof(name));
	if (g_UpPlayer[client].open && !GetEntProp(client, Prop_Send, "m_bInUpgradeZone"))
	{
		g_UpPlayer[client].open = false; // the screen closes when they walk out
	}
	if (!UpPure_Pick(g_UpPlayer[client], list))
	{
		Titan_PrintToChat(client, "You get the %s upgrades when you close the station.", name);
		return;
	}
	UpLists_Changed(client, why);
}

static void UpLists_Changed(int client, const char[] why)
{
	char name[16];
	UpPure_KindName(g_hUpAll.Get(UpLists_ListOf(client), UpList::kind), name, sizeof(name));
	UpLists_Tell(client);
	UpLists_Log(client, why);
	AutoUpgrade_ListPicked(client);
	if (g_bUpExt)
	{
		return; // each class has its own, and there are no signs
	}
	Titan_PrintToChat(client, "Your station has the %s upgrades now. Only yours, nobody else's.", name);
}

/** The player's own game reads their list. */
static void UpLists_Tell(int client)
{
	UpList list;
	g_hUpAll.GetArray(UpLists_ListOf(client), list, sizeof(list));
	UpLists_Send(client, list.path);
}

/** Every player's game reads their list again. */
void UpLists_TellAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && g_UpPlayer[client].class != 0)
		{
			UpLists_Tell(client);
		}
	}
}

void UpLists_Send(int client, const char[] path)
{
	if (IsFakeClient(client))
	{
		return;
	}
	Event event = CreateEvent("upgrades_file_changed", true);
	if (event != null)
	{
		event.SetString("path", path);
		event.FireToClient(client);
		event.Cancel();
	}
}

static void UpLists_Log(int client, const char[] why)
{
	char steamid[32], name[16];
	int list = UpLists_ListOf(client);
	ArrayList places = g_hUpAll.Get(list, UpList::places);
	UpPure_KindName(g_hUpAll.Get(list, UpList::kind), name, sizeof(name));
	AutoUpgrade_SteamId(client, steamid, sizeof(steamid));
	LogMessage("upgrade lists: %s %s has the %s list now (%d upgrades): %s", steamid,
		g_AutoClassNames[view_as<int>(TF2_GetPlayerClass(client))], name, places.Length, why);
}

/* ------------------------------ the signs --------------------------------- */

/** From OnEntityCreated: a new round makes the signs again. */
void UpLists_OnEntityCreated(int entity, const char[] classname)
{
	if (g_bUpOn && StrEqual(classname, "func_button"))
	{
		SDKHook(entity, SDKHook_SpawnPost, UpLists_OnButton);
	}
}

public void UpLists_OnButton(int entity)
{
	if (g_bUpOn)
	{
		UpLists_HookSign(entity);
	}
}

bool UpLists_HookSign(int button)
{
	return UpLists_SignList(button) != -1 && SDKHookEx(button, SDKHook_OnTakeDamage, UpLists_OnShot)
		&& SDKHookEx(button, SDKHook_Use, UpLists_OnPress);
}

/** The list a button is the sign for, -1 for any other button. */
int UpLists_SignList(int button)
{
	char name[64];
	GetEntPropString(button, Prop_Data, "m_iName", name, sizeof(name));
	return UpPure_ListOfKind(g_hUpAll, UpPure_KindOfSign(name));
}

/** The map itself passes on who shot the sign before, so the player is taken from the hit. */
public Action UpLists_OnShot(int button, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	UpLists_OnSign(button, attacker);
	return Plugin_Continue;
}

/** A player who presses it is both the activator and the caller. The map's own inputs have another caller. */
public Action UpLists_OnPress(int button, int activator, int caller, UseType type, float value)
{
	if (activator == caller)
	{
		UpLists_OnSign(button, activator);
	}
	return Plugin_Continue;
}

static void UpLists_OnSign(int button, int client)
{
	if (!g_bUpOn || client < 1 || client > MaxClients || !IsClientInGame(client) || Upgrade_IsBot(client)
		|| g_UpPlayer[client].class == 0)
	{
		return;
	}
	int list = UpLists_SignList(button);
	int waits = g_UpPlayer[client].next;
	if (list != -1 && list != (waits == -1 ? g_UpPlayer[client].list : waits))
	{
		UpLists_Give(client, list, "sign");
	}
}

/* ------------------------------ the station ------------------------------- */

/** From OnClientCommandKeyValues, before TF2 runs the command. */
void UpLists_BeforeCommand(int client, const char[] command, KeyValues kv)
{
	s_iUpBuyPool = -1;
	if (!g_bUpOn || g_bUpOwn)
	{
		return;
	}
	if (StrEqual(command, "MvM_UpgradesBegin", false))
	{
		g_UpPlayer[client].open = true;
	}
	else if (StrEqual(command, "MvM_UpgradesDone", false))
	{
		if (UpPure_Close(g_UpPlayer[client]))
		{
			UpLists_Changed(client, "screen closed");
		}
	}
	else if (StrEqual(command, "MVM_Upgrade", false))
	{
		bool extended = g_bUpExt;
		if (UpLists_Keep())
		{
			UpLists_Translate(client, kv);
		}
		else if (extended)
		{
			UpLists_Refuse(kv); // the player's game still had our list
		}
	}
}

static void UpLists_Refuse(KeyValues kv)
{
	if (!kv.GotoFirstSubKey())
	{
		return;
	}
	do
	{
		kv.SetNum("upgrade", -1);
	}
	while (kv.GotoNextKey());
	kv.Rewind();
}

/**
 * Each part of the command names an upgrade by its place in the player's list. TF2 ignores place -1.
 * A player who closes the station with Cancel, or asks for a refund, with nothing to undo sends a command with one
 * empty part: that names no place, so it is nothing to log.
 */
static void UpLists_Translate(int client, KeyValues kv)
{
	int list = UpLists_ListOf(client);
	if (!kv.GotoFirstSubKey())
	{
		return;
	}
	do
	{
		bool empty = kv.GetDataType("upgrade") == KvData_None;
		int place = kv.GetNum("upgrade", -1);
		int at = UpPure_ToPool(g_hUpAll, list, place);
		kv.SetNum("upgrade", at);
		if (empty)
		{
			continue;
		}
		if (at == -1)
		{
			char steamid[32], name[16];
			AutoUpgrade_SteamId(client, steamid, sizeof(steamid));
			UpPure_KindName(g_hUpAll.Get(list, UpList::kind), name, sizeof(name));
			LogMessage("upgrade lists: %s %s asked for place %d, which the %s list does not have", steamid,
				g_AutoClassNames[view_as<int>(TF2_GetPlayerClass(client))], place, name);
			continue;
		}
		if (kv.GetNum("count") > 0 && !UpExt_FitsNow(client, at, kv.GetNum("itemslot")))
		{
			kv.SetNum("upgrade", -1);
			Titan_PrintToChat(client, "That upgrade does nothing on this item, so you did not pay for it. Type !upgrades to see what fits.");
			continue;
		}
		s_iUpBuyPlace = place;
		s_iUpBuyPool = at;
		s_iUpBuySlot = kv.GetNum("itemslot");
		s_iUpBuyCount = kv.GetNum("count");
	}
	while (kv.GotoNextKey());
	kv.Rewind();
	s_iUpBuyCash = GetEntProp(client, Prop_Send, "m_nCurrency");
}

/** From OnClientCommandKeyValues_Post: what TF2 took. */
void UpLists_AfterCommand(int client)
{
	if (s_iUpBuyPool == -1)
	{
		return;
	}
	int cash = GetEntProp(client, Prop_Send, "m_nCurrency");
	if (cash != s_iUpBuyCash)
	{
		char steamid[32], name[16];
		UpEntry entry;
		g_hUpPool.GetArray(s_iUpBuyPool, entry, sizeof(entry));
		AutoUpgrade_SteamId(client, steamid, sizeof(steamid));
		UpPure_KindName(g_hUpAll.Get(UpLists_ListOf(client), UpList::kind), name, sizeof(name));
		LogMessage("upgrade lists: %s %s %s \"%s\" slot=%d from the %s list, place %d is %d of all, cash=%d after=%d", steamid,
			g_AutoClassNames[view_as<int>(TF2_GetPlayerClass(client))], s_iUpBuyCount < 0 ? "sold" : "bought", entry.attr,
			s_iUpBuySlot, name, s_iUpBuyPlace, s_iUpBuyPool, s_iUpBuyCash, cash);
	}
	s_iUpBuyPool = -1;
}
