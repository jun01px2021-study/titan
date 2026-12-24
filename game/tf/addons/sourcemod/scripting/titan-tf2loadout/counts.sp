// titan-tf2loadout: the counts of the Strange items of a loadout (#1911).
// Kills on players come from titan-maps, which sends them to the site itself
// (Weapons_StrangeKill). All other counts go to the site from here, as totals
// per player and item: every COUNTS_FLUSH seconds and before
// the player's session ends. x1000 missions have thousands of robots, so never
// one event each, and the number on the weapon follows once a second at most.
//
// Which part counts what: robots here, kills on players in kills.sp, the rest
// (damage, healing, buildings, tanks) in parts.sp. What an item counts by itself
// (ÜberCharges, sapped buildings, points): events.sp.
//
// Not counted, as on the site: bots, a player the server stands in for, idle
// servers (titan/nopay) and robots staff brought in for a test (titan/stafftest).

#define COUNTS_FLUSH 30.0
#define COUNTS_SHOW  1.0
/** What the event takes (items-tf2-loadouts.ts): rows, and how much one row adds. */
#define COUNTS_ROWS_MAX 32
#define COUNTS_ADD_MAX  1000000

/* Counted since the last flush: Tf2L_CountKey and how many. Kills on players are here for the log only. */
static ArrayList s_hNew[MAXPLAYERS + 1];
/* An item of this player has a new number that is not on it yet. */
static bool s_bShow[MAXPLAYERS + 1];
static Handle s_hShow;

void Counts_Start()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_hNew[client] = new ArrayList(2);
	}
	HookEvent("player_death", Counts_OnDeath);
	CreateTimer(COUNTS_FLUSH, Counts_FlushTimer, _, TIMER_REPEAT);
}

void Counts_Forget(int client)
{
	s_hNew[client].Clear();
	s_bShow[client] = false;
}

/** Map end: every player unloaded already (Counts_Flush), and SourceMod ends the timer itself. */
void Counts_Reset()
{
	s_hShow = null;
	for (int client = 0; client <= MaxClients; client++)
	{
		Counts_Forget(client);
	}
}

/** `add` more for this Strange Part of the weapon at `i` (Weapons_StrangeSlot, Weapons_StrangeOf), when it has the part. */
void Counts_Part(int client, int i, int type, int add = 1)
{
	if (add <= 0 || !Weapons_HasPart(i, type))
	{
		return;
	}
	Counts_Add(client, Weapons_StrangeItem(i), type, add);
	Counts_ShowSoon(client);
}

/** The new numbers of this player go on their items within COUNTS_SHOW. */
void Counts_ShowSoon(int client)
{
	s_bShow[client] = true;
	if (s_hShow == null)
	{
		s_hShow = CreateTimer(COUNTS_SHOW, Counts_ShowTimer, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** `add` more of `type` with this Strange item. Returns the new count. */
int Counts_Add(int client, int defindex, int type, int add)
{
	int key = Tf2L_CountKey(defindex, type);
	int i = s_hNew[client].FindValue(key, 0);
	if (i == -1)
	{
		i = s_hNew[client].Push(key);
		s_hNew[client].Set(i, 0, 1);
	}
	s_hNew[client].Set(i, Tf2L_Sum(s_hNew[client].Get(i, 1), add), 1);
	return Fetch_AddCount(client, defindex, type, add);
}

/* --------------------------------- robots --------------------------------- */

public void Counts_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (victim <= 0 || !Tf2L_IsHuman(attacker) || !IsClientInGame(victim))
	{
		return;
	}
	bool feigned = (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0;
	if (!Tf2L_IsRobotKill(Titan_IsMvM(), IsFakeClient(victim), GetClientTeam(victim), GetClientTeam(attacker), feigned)
		|| Titan_IsForcedRobot(victim) || TitanAutoplay_Is(attacker) || TitanNoPay_Is())
	{
		return;
	}
	int i = Weapons_StrangeSlot(attacker, TitanTf2Loadout_KillWeapon(event, attacker));
	if (i == -1)
	{
		return;
	}
	int classType = view_as<int>(TF2_GetPlayerClass(victim));
	bool giant = GetEntProp(victim, Prop_Send, "m_bIsMiniBoss") != 0;
	bool halloween = TF2_IsHolidayActive(TFHoliday_Halloween);
	for (int part = 0; part < Weapons_PartCount(i); part++)
	{
		int type = Weapons_PartType(i, part);
		if (Tf2L_RobotCounts(type, classType, giant, halloween))
		{
			Counts_Part(attacker, i, type);
		}
	}
}

public Action Counts_ShowTimer(Handle timer)
{
	s_hShow = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bShow[client])
		{
			s_bShow[client] = false;
			Weapons_ShowParts(client);
			Counters_Show(client);
		}
	}
	return Plugin_Stop;
}

/* --------------------------------- ranks ---------------------------------- */

/**
 * The item's first counter (`type`) went up by `add` to `count`: at a new rank everybody reads TF2's own line for it, each in their own
 * language ("Bob's Rocket Launcher has reached a new rank: Wicked Nasty!").
 */
void Counts_TellRank(int client, int defindex, int type, int count, int add)
{
	int rank = Tf2L_Rank(count, type);
	if (rank == Tf2L_Rank(count - add, type))
	{
		return;
	}
	char name[MAX_NAME_LENGTH], item[64], token[40], weapon[64];
	GetClientName(client, name, sizeof(name));
	Items_Name(defindex, item, sizeof(item));
	LogMessage("Strange %s (%d) of a TF2 loadout: rank %d with %d counted", item, defindex, rank, count); // no name or SteamID
	if (GetFeatureStatus(FeatureType_Native, "TF2Econ_GetLocalizedItemName") != FeatureStatus_Available
		|| !TF2Econ_GetLocalizedItemName(defindex, weapon, sizeof(weapon)))
	{
		strcopy(weapon, sizeof(weapon), item);
	}
	Tf2L_RankToken(type, rank, token, sizeof(token));
	Handle msg = StartMessageAll("TextMsg", USERMSG_RELIABLE);
	if (msg == null)
	{
		return;
	}
	BfWriteByte(msg, 3); // HUD_PRINTTALK
	BfWriteString(msg, "#TF_HUD_Event_KillEater_Leveled_Chat");
	BfWriteString(msg, name);
	BfWriteString(msg, weapon);
	BfWriteString(msg, token);
	BfWriteString(msg, "");
	EndMessage();
}

/* -------------------------------- the site -------------------------------- */

public Action Counts_FlushTimer(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Counts_Flush(client);
		}
	}
	return Plugin_Continue;
}

/** Sends what added up for this player, and says it in the log. */
void Counts_Flush(int client)
{
	ArrayList added = s_hNew[client];
	// Without titan-api it waits: the total goes out once it is back.
	if (added.Length == 0 || !g_bApi || !Tf2L_IsHuman(client))
	{
		return;
	}
	for (int i = added.Length - 1; i >= 0; i--)
	{
		int type = Tf2L_KeyType(added.Get(i, 0));
		int defindex = Tf2L_KeyDefindex(added.Get(i, 0));
		char item[64], what[32];
		Items_Name(defindex, item, sizeof(item));
		FormatEx(what, sizeof(what), type == TF2L_KILLS ? "player kills" : type == TF2L_ROBOTS ? "robots destroyed"
			: Tf2L_IsOwnCounter(type) ? "of count %d" : "of part %d", type);
		LogMessage("Strange %s (%d) of a TF2 loadout: %d more %s, %d in all", item, defindex, added.Get(i, 1), what,
			Fetch_CountOf(client, defindex, type)); // no name or SteamID
		if (type == TF2L_KILLS)
		{
			added.Erase(i); // titan-maps sends the kills
		}
	}
	while (added.Length > 0)
	{
		Counts_Send(client, added);
	}
}

/** One event with as much of `added` as it takes; that much goes off the list. */
static void Counts_Send(int client, ArrayList added)
{
	JSONArray counts = new JSONArray();
	for (int i = added.Length - 1; i >= 0 && counts.Length < COUNTS_ROWS_MAX; i--)
	{
		int key = added.Get(i, 0);
		int left = added.Get(i, 1);
		int add = left < COUNTS_ADD_MAX ? left : COUNTS_ADD_MAX;
		JSONObject row = new JSONObject();
		row.SetInt("add", add);
		row.SetInt("defindex", Tf2L_KeyDefindex(key));
		row.SetInt("type", Tf2L_KeyType(key));
		counts.Push(row);
		delete row;
		if (add == left)
		{
			added.Erase(i);
		}
		else
		{
			added.Set(i, left - add, 1);
		}
	}
	JSONObject payload = new JSONObject();
	payload.Set("counts", counts);
	TitanAPI_Emit(client, TITAN_EV_ITEMS_LOADOUT_COUNT, payload, TITAN_EV_ITEMS_LOADOUT_COUNT_FLAGS);
	delete payload;
	delete counts;
}
