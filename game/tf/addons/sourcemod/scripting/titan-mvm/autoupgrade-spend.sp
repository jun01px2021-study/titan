// titan-mvm auto-upgrade: spending the cash on a class plan, and the log of each decision
// (titantf/titan#817, #1327). Used by autoupgrade.sp.
//
// Log lines (grep "autoupgrade:"), one per decision:
//   autoupgrade: <steamid> <class> buy <slot> "<upgrade>" cost=<n> cash=<n> reason=step<k> level<l> <stock|MA|custom>-list
//   autoupgrade: <steamid> <class> skip <slot> "<upgrade>" cost=<n> cash=<n> reason=<why>
// <why>: cash (the step costs more than the cash: the plan waits for more), refused (TF2 turned the
// buy down: maxed, or not for the item in that slot), not-in-list (the station's list lacks it),
// no-item (nothing in that slot), batch-limit (goes on the next second), no-plan, no-list.
// A skip is logged when its reason for that step changed, so a player standing in a station does
// not fill the log; every buy is logged.

#define AUTO_SLOT_NONE -2

static StringMap s_hAutoRefused[MAXPLAYERS + 1];
static StringMap s_hAutoSaid[MAXPLAYERS + 1];

/** Forgets what TF2 turned down and which skips were logged: everything is tried again. */
void AutoUpgrade_Forget(int client)
{
	delete s_hAutoRefused[client];
	delete s_hAutoSaid[client];
}

/** Forgets only what TF2 turned down (more cash: a refund or a cap that moved may allow it now). */
void AutoUpgrade_ForgetRefused(int client)
{
	delete s_hAutoRefused[client];
}

/**
 * One batch: the plan in order, inside one MvM_UpgradesBegin/Done session like the station panel.
 * True when it stopped at the batch limit, so the caller runs it again next second.
 */
bool AutoUpgrade_Spend(int client, int class)
{
	int start = AutoUpgrade_Cash(client);
	if (class < 1 || class >= sizeof(g_hAutoPlans) || g_hAutoPlans[class].Length == 0)
	{
		AutoUpgrade_Decide(client, class, -1, false, AUTO_SLOT_NONE, "-", 0, start, "no-plan");
		return false;
	}
	if (!AutoUpgrade_Refresh())
	{
		AutoUpgrade_Decide(client, class, -1, false, AUTO_SLOT_NONE, "-", 0, start, "no-list");
		return false;
	}
	int count = 0;
	bool begun = false, waiting = false, limited = false;
	char bought[256], part[AUTO_ATTR_LEN + 8], reason[32], kind[8];
	AutoUpgrade_ListKind(kind, sizeof(kind));
	AutoStep step;
	AutoEntry entry;
	for (int s = 0; s < g_hAutoPlans[class].Length && !waiting && !limited; s++)
	{
		g_hAutoPlans[class].GetArray(s, step);
		if (step.slot >= 0 && step.slot <= 2 && GetPlayerWeaponSlot(client, step.slot) == -1)
		{
			AutoUpgrade_Decide(client, class, s, false, step.slot, step.attr, 0, AutoUpgrade_Cash(client), "no-item");
			continue;
		}
		if (!AutoUpgrade_ListHas(step))
		{
			AutoUpgrade_Decide(client, class, s, false, step.slot, step.attr, 0, AutoUpgrade_Cash(client), "not-in-list");
			continue;
		}
		int group = step.slot == AUTO_SLOT_PLAYER ? AUTO_GROUP_PLAYER : AUTO_GROUP_ITEM;
		for (int i = 0; i < g_hAutoList.Length && !waiting && !limited; i++)
		{
			g_hAutoList.GetArray(i, entry);
			if (entry.group != group || !StrEqual(entry.attr, step.attr, false))
			{
				continue;
			}
			if (AutoUpgrade_IsRefused(client, step.slot, i))
			{
				AutoUpgrade_Decide(client, class, s, false, step.slot, entry.attr, entry.cost, AutoUpgrade_Cash(client), "refused");
				continue;
			}
			int levels = 0;
			while (true)
			{
				int cash = AutoUpgrade_Cash(client);
				if (count >= AUTO_MAX_BUYS)
				{
					limited = true;
					AutoUpgrade_Decide(client, class, s, false, step.slot, entry.attr, entry.cost, cash, "batch-limit");
					break;
				}
				if (cash < entry.cost)
				{
					waiting = true;
					AutoUpgrade_Decide(client, class, s, false, step.slot, entry.attr, entry.cost, cash, "cash");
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
					AutoUpgrade_Decide(client, class, s, false, step.slot, entry.attr, entry.cost, cash, "refused");
					break;
				}
				levels++;
				count++;
				FormatEx(reason, sizeof(reason), "step%d level%d %s-list", s + 1, levels, kind);
				AutoUpgrade_Decide(client, class, s, true, step.slot, entry.attr, cash - AutoUpgrade_Cash(client), cash, reason);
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
	if (count > 0)
	{
		int left = AutoUpgrade_Cash(client);
		Titan_PrintToChat(client, "Auto-upgrade bought %s for $%d ($%d left).", bought, start - left, left);
	}
	return limited;
}

int AutoUpgrade_Cash(int client)
{
	return GetEntProp(client, Prop_Send, "m_nCurrency");
}

/**
 * Logs one decision. `step` is the plan step (from 0), -1 for none. A skip is only logged when its
 * reason for that step changed since the last one logged; buys are always logged.
 */
void AutoUpgrade_Decide(int client, int class, int step, bool buy, int slot, const char[] attr, int cost, int cash, const char[] reason)
{
	char key[16], said[24];
	FormatEx(key, sizeof(key), "%d:%d", class, step);
	if (buy)
	{
		// After a buy, the next skip of this step is news again.
		if (s_hAutoSaid[client] != null)
		{
			s_hAutoSaid[client].Remove(key);
		}
	}
	else
	{
		if (s_hAutoSaid[client] == null)
		{
			s_hAutoSaid[client] = new StringMap();
		}
		else if (s_hAutoSaid[client].GetString(key, said, sizeof(said)) && StrEqual(said, reason))
		{
			return;
		}
		s_hAutoSaid[client].SetString(key, reason);
	}
	char steamid[32], slotName[12], className[12] = "none";
	if (!GetClientAuthId(client, AuthId_Steam3, steamid, sizeof(steamid)))
	{
		strcopy(steamid, sizeof(steamid), "[U:1:?]");
	}
	if (class > 0 && class < sizeof(g_AutoClassNames))
	{
		strcopy(className, sizeof(className), g_AutoClassNames[class]);
	}
	AutoUpgrade_SlotName(slot, slotName, sizeof(slotName));
	LogMessage("autoupgrade: %s %s %s %s \"%s\" cost=%d cash=%d reason=%s", steamid, className,
		buy ? "buy" : "skip", slotName, attr, cost, cash, reason);
}

static void AutoUpgrade_SlotName(int slot, char[] out, int size)
{
	static const char names[][] = { "primary", "secondary", "melee", "slot3", "sapper", "pda", "watch" };
	if (slot == AUTO_SLOT_PLAYER)
	{
		strcopy(out, size, "player");
	}
	else if (slot >= 0 && slot < sizeof(names))
	{
		strcopy(out, size, names[slot]);
	}
	else
	{
		strcopy(out, size, "-");
	}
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
	return AutoUpgrade_Cash(client) < cash;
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
