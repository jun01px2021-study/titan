// titan-mvm: optional auto-upgrade (titantf/titan#817).
//
//   sm_autoupgrade   players: turns auto-upgrade on or off (remembered between sessions in the
//                    clientprefs cookie titan_mvm_autoupgrade; off by default)
//
// While a player who turned it on stands in an upgrade station, alive on RED, their cash goes to
// their class's plan, in order: a step buys its upgrade one level at a time until TF2 turns it down
// (capped, or not for the item in that slot), then the plan goes on with the next step. When the
// next step costs more than the cash left, it waits for more cash instead of buying something further
// down. It runs again whenever the cash changes (pickups, wave bonus, a refund), at each wave start
// and after a lost wave.
//
// Buys go through TF2's own upgrade command, as !upgrades does (upgrade-menu.sp), so TF2 keeps the
// prices, the caps, the checkpoint of a lost wave and its own full refund on a class change; the new
// class's plan is bought the next time the player stands in a station. Manual buys stay as they are,
// and only the player's own cash is spent. Bots never auto-buy.
//
// Plans: configs/titan-mvm-autoupgrade.txt (setup.sh installs it), one step per line,
// "<class> <slot> <upgrade attribute>", slot one of primary, secondary, melee, sapper, pda, watch or
// player. A server without that file uses the same plans built into autoupgrade-data.sp.
// Each batch logs one line:
//   titan-mvm: auto-upgrade <player> (<class>) bought <n> for $<spent>: <upgrades>; $<left> left

#undef REQUIRE_EXTENSIONS
#include <clientprefs>
#define REQUIRE_EXTENSIONS

#include "autoupgrade-data.sp"

static bool s_bAutoReady;
static Cookie s_hAutoCookie;
static int s_iAutoUser[MAXPLAYERS + 1];
static int s_iAutoOn[MAXPLAYERS + 1];
static int s_iAutoCash[MAXPLAYERS + 1];
static int s_iAutoClass[MAXPLAYERS + 1];
static StringMap s_hAutoRefused[MAXPLAYERS + 1];

/** From UpgradeFiles_OnMapStart: registers once, reloads the plans, forgets the last map's list. */
void AutoUpgrade_OnMapStart()
{
	if (!s_bAutoReady)
	{
		s_bAutoReady = true;
		if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
		{
			s_hAutoCookie = new Cookie("titan_mvm_autoupgrade", "MvM auto-upgrade: 1 on, 0 off", CookieAccess_Private);
		}
		RegConsoleCmd("sm_autoupgrade", Command_AutoUpgrade, "Turn MvM auto-upgrade on or off: in an upgrade station it spends your cash on your class's upgrade plan");
		HookEventEx("mvm_begin_wave", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("mvm_wave_failed", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
	}
	AutoUpgrade_DataOnMapStart();
	AutoUpgrade_Retry();
	CreateTimer(1.0, AutoUpgrade_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

void AutoUpgrade_OnRetry(Event event, const char[] name, bool dontBroadcast)
{
	AutoUpgrade_Retry();
}

/** Every player is tried again, upgrades TF2 turned down included. */
static void AutoUpgrade_Retry()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iAutoCash[client] = -1;
		delete s_hAutoRefused[client];
	}
}

public Action Command_AutoUpgrade(int client, int args)
{
	if (client == 0)
	{
		ReplyToCommand(client, "[titan-mvm] Players turn auto-upgrade on or off in game.");
		return Plugin_Handled;
	}
	AutoUpgrade_Own(client);
	bool on = !AutoUpgrade_IsOn(client);
	if (args > 0)
	{
		char arg[8];
		GetCmdArg(1, arg, sizeof(arg));
		on = StrEqual(arg, "on", false) || StrEqual(arg, "1");
	}
	s_iAutoOn[client] = on ? 1 : 0;
	if (s_hAutoCookie != null && AreClientCookiesCached(client))
	{
		char value[4];
		IntToString(on ? 1 : 0, value, sizeof(value));
		s_hAutoCookie.Set(client, value);
	}
	if (!on)
	{
		Titan_PrintToChat(client, "Auto-upgrade is off: you buy your own upgrades.");
		return Plugin_Handled;
	}
	s_iAutoCash[client] = -1;
	int class = view_as<int>(TF2_GetPlayerClass(client));
	char plan[192];
	AutoStep step;
	for (int i = 0; class > 0 && class < sizeof(g_hAutoPlans) && i < g_hAutoPlans[class].Length; i++)
	{
		g_hAutoPlans[class].GetArray(i, step);
		if (plan[0] != '\0')
		{
			StrCat(plan, sizeof(plan), ", ");
		}
		StrCat(plan, sizeof(plan), step.attr);
	}
	if (plan[0] == '\0')
	{
		strcopy(plan, sizeof(plan), "nothing for this class");
	}
	Titan_PrintToChat(client, "Auto-upgrade is on: in an upgrade station your cash buys, in order: %s. Type !autoupgrade again to turn it off.", plan);
	return Plugin_Handled;
}

/** Resets a client's state when the slot changed hands. */
static void AutoUpgrade_Own(int client)
{
	int user = GetClientUserId(client);
	if (s_iAutoUser[client] == user)
	{
		return;
	}
	s_iAutoUser[client] = user;
	s_iAutoOn[client] = -1;
	s_iAutoCash[client] = -1;
	s_iAutoClass[client] = 0;
	delete s_hAutoRefused[client];
}

/** The saved choice once the cookies are in; off until then, and off by default. */
static bool AutoUpgrade_IsOn(int client)
{
	if (s_iAutoOn[client] == -1 && s_hAutoCookie != null && AreClientCookiesCached(client))
	{
		char value[4];
		s_hAutoCookie.Get(client, value, sizeof(value));
		s_iAutoOn[client] = value[0] == '1' ? 1 : 0;
	}
	return s_iAutoOn[client] == 1;
}

Action AutoUpgrade_Tick(Handle timer)
{
	bool checked = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || IsFakeClient(client))
		{
			continue;
		}
		AutoUpgrade_Own(client);
		if (!AutoUpgrade_IsOn(client) || !IsPlayerAlive(client) || TF2_GetClientTeam(client) != TFTeam_Red
			|| !GetEntProp(client, Prop_Send, "m_bInUpgradeZone"))
		{
			continue;
		}
		if (!checked)
		{
			if (!Mvm_Playing())
			{
				return Plugin_Continue;
			}
			checked = true;
		}
		int class = view_as<int>(TF2_GetPlayerClass(client));
		if (class != s_iAutoClass[client])
		{
			s_iAutoClass[client] = class;
			s_iAutoCash[client] = -1;
			delete s_hAutoRefused[client];
		}
		if (GetEntProp(client, Prop_Send, "m_nCurrency") == s_iAutoCash[client])
		{
			continue;
		}
		AutoUpgrade_Spend(client, class);
		s_iAutoCash[client] = GetEntProp(client, Prop_Send, "m_nCurrency");
	}
	return Plugin_Continue;
}

/** One batch: the plan in order, inside one MvM_UpgradesBegin/Done session like the station panel. */
static void AutoUpgrade_Spend(int client, int class)
{
	if (class < 1 || class >= sizeof(g_hAutoPlans) || g_hAutoPlans[class].Length == 0 || !AutoUpgrade_Refresh())
	{
		return;
	}
	int start = GetEntProp(client, Prop_Send, "m_nCurrency");
	int count = 0;
	bool begun = false, waiting = false;
	char bought[256], part[AUTO_ATTR_LEN + 8];
	AutoStep step;
	AutoEntry entry;
	for (int s = 0; s < g_hAutoPlans[class].Length && !waiting && count < AUTO_MAX_BUYS; s++)
	{
		g_hAutoPlans[class].GetArray(s, step);
		int group = step.slot == AUTO_SLOT_PLAYER ? AUTO_GROUP_PLAYER : AUTO_GROUP_ITEM;
		for (int i = 0; i < g_hAutoList.Length && !waiting && count < AUTO_MAX_BUYS; i++)
		{
			g_hAutoList.GetArray(i, entry);
			if (entry.group != group || !StrEqual(entry.attr, step.attr, false) || AutoUpgrade_IsRefused(client, step.slot, i))
			{
				continue;
			}
			int levels = 0;
			while (count < AUTO_MAX_BUYS)
			{
				int cash = GetEntProp(client, Prop_Send, "m_nCurrency");
				if (cash < entry.cost)
				{
					waiting = true;
					break;
				}
				if (!begun)
				{
					AutoUpgrade_Session(client, true);
					begun = true;
				}
				if (!AutoUpgrade_BuyOne(client, step.slot, i, cash))
				{
					AutoUpgrade_SetRefused(client, step.slot, i);
					break;
				}
				levels++;
				count++;
			}
			if (levels > 0)
			{
				if (bought[0] != '\0')
				{
					StrCat(bought, sizeof(bought), ", ");
				}
				strcopy(part, sizeof(part), entry.attr);
				if (levels > 1)
				{
					Format(part, sizeof(part), "%s x%d", part, levels);
				}
				StrCat(bought, sizeof(bought), part);
			}
		}
	}
	if (begun)
	{
		AutoUpgrade_Session(client, false);
	}
	if (count == 0)
	{
		return;
	}
	int left = GetEntProp(client, Prop_Send, "m_nCurrency");
	LogMessage("titan-mvm: auto-upgrade %L (%s) bought %d for $%d: %s; $%d left", client, g_AutoClassNames[class], count, start - left, bought, left);
	Titan_PrintToChat(client, "Auto-upgrade bought %s for $%d ($%d left).", bought, start - left, left);
}

static void AutoUpgrade_Session(int client, bool begin)
{
	KeyValues kv;
	if (begin)
	{
		kv = new KeyValues("MvM_UpgradesBegin");
	}
	else
	{
		kv = new KeyValues("MvM_UpgradesDone");
		kv.SetNum("num_upgrades", 0);
	}
	FakeClientCommandKeyValues(client, kv);
	delete kv;
}

/** True when TF2 took the cash: a buy it turns down leaves the cash where it was. */
static bool AutoUpgrade_BuyOne(int client, int slot, int index, int cash)
{
	KeyValues kv = new KeyValues("MVM_Upgrade");
	kv.JumpToKey("upgrade", true);
	kv.SetNum("itemslot", slot);
	kv.SetNum("upgrade", index);
	kv.SetNum("count", 1);
	kv.Rewind();
	FakeClientCommandKeyValues(client, kv);
	delete kv;
	return GetEntProp(client, Prop_Send, "m_nCurrency") < cash;
}

/** Per list, class, item slot, the weapon in it, and upgrade. */
static void AutoUpgrade_RefusedKey(int client, int slot, int index, char[] key, int size)
{
	int item = -1;
	if (slot >= 0 && slot <= 2)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon != -1)
		{
			item = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
		}
	}
	FormatEx(key, size, "%d:%d:%d:%d:%d", g_iAutoListGen, view_as<int>(TF2_GetPlayerClass(client)), slot, item, index);
}

static bool AutoUpgrade_IsRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		return false;
	}
	char key[48];
	AutoUpgrade_RefusedKey(client, slot, index, key, sizeof(key));
	return s_hAutoRefused[client].ContainsKey(key);
}

static void AutoUpgrade_SetRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		s_hAutoRefused[client] = new StringMap();
	}
	char key[48];
	AutoUpgrade_RefusedKey(client, slot, index, key, sizeof(key));
	s_hAutoRefused[client].SetValue(key, true);
}

