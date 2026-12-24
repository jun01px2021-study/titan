// titan-tf2loadout: what the Strange weapons of a loadout count besides the
// kills on players (#1911). Kills on players come from titan-maps, which sends
// them to the site itself (Weapons_StrangeKill). Robots of MvM are counted
// here, under the part "Robots Destroyed", and go to the site as totals per
// player and weapon: every COUNTS_FLUSH seconds and before the player's
// session ends. x1000 missions have thousands of them, so never one event
// each, and the number on the weapon follows once a second at most.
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
/* A part of this player's weapons has a new number that is not on the weapon yet. */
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

/** `add` more of `type` with this Strange weapon. Returns the new count. */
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
	int defindex = event.GetInt("weapon_def_index");
	if (Counts_IsSentryOf(event.GetInt("inflictor_entindex"), attacker))
	{
		// TF2 counts what a sentry destroys on its builder's wrench.
		int wrench = GetPlayerWeaponSlot(attacker, 2);
		defindex = wrench == -1 ? -1 : GetEntProp(wrench, Prop_Send, "m_iItemDefinitionIndex");
	}
	if (!Weapons_IsStrange(attacker, defindex))
	{
		return;
	}
	Counts_Add(attacker, defindex, TF2L_ROBOTS, 1);
	s_bShow[attacker] = true;
	if (s_hShow == null)
	{
		s_hShow = CreateTimer(COUNTS_SHOW, Counts_ShowTimer, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** `inflictor` is a sentry of this player, or a rocket of one. */
static bool Counts_IsSentryOf(int inflictor, int builder)
{
	if (inflictor <= MaxClients || !IsValidEntity(inflictor))
	{
		return false;
	}
	char classname[32];
	GetEntityClassname(inflictor, classname, sizeof(classname));
	if (StrEqual(classname, "tf_projectile_sentryrocket"))
	{
		inflictor = GetEntPropEnt(inflictor, Prop_Send, "m_hOwnerEntity");
		if (inflictor <= MaxClients)
		{
			return false;
		}
		GetEntityClassname(inflictor, classname, sizeof(classname));
	}
	return StrEqual(classname, "obj_sentrygun") && GetEntPropEnt(inflictor, Prop_Send, "m_hBuilder") == builder;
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
		}
	}
	return Plugin_Stop;
}

/* --------------------------------- ranks ---------------------------------- */

/**
 * The weapon's kills went up to `kills`: at a new rank everybody reads TF2's own line for it, each in their own
 * language ("Bob's Rocket Launcher has reached a new rank: Wicked Nasty!").
 */
void Counts_TellRank(int client, int defindex, int kills)
{
	int rank = Tf2L_Rank(kills);
	if (rank == Tf2L_Rank(kills - 1))
	{
		return;
	}
	char name[MAX_NAME_LENGTH], item[64], token[24], weapon[64];
	GetClientName(client, name, sizeof(name));
	Items_Name(defindex, item, sizeof(item));
	LogMessage("Strange %s (%d) of a TF2 loadout: rank %d with %d kills", item, defindex, rank, kills); // no name or SteamID
	if (GetFeatureStatus(FeatureType_Native, "TF2Econ_GetLocalizedItemName") != FeatureStatus_Available
		|| !TF2Econ_GetLocalizedItemName(defindex, weapon, sizeof(weapon)))
	{
		strcopy(weapon, sizeof(weapon), item);
	}
	FormatEx(token, sizeof(token), "#KillEaterRank%d", rank);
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

/** Sends what added up for this player as one event, and says it in the log. */
void Counts_Flush(int client)
{
	int length = s_hNew[client].Length;
	// Without titan-api it waits: the total goes out once it is back.
	if (length == 0 || !g_bApi || !Tf2L_IsHuman(client))
	{
		return;
	}
	JSONArray counts = new JSONArray();
	for (int i = 0; i < length; i++)
	{
		int key = s_hNew[client].Get(i, 0);
		int add = s_hNew[client].Get(i, 1);
		int type = Tf2L_KeyType(key);
		int defindex = Tf2L_KeyDefindex(key);
		char item[64];
		Items_Name(defindex, item, sizeof(item));
		LogMessage("Strange %s (%d) of a TF2 loadout: %d more %s, %d in all", item, defindex, add,
			type == TF2L_KILLS ? "player kills" : "robots destroyed", Fetch_CountOf(client, defindex, type)); // no name or SteamID
		if (type == TF2L_KILLS || counts.Length >= COUNTS_ROWS_MAX)
		{
			continue; // titan-maps sends the kills
		}
		JSONObject row = new JSONObject();
		row.SetInt("add", add < COUNTS_ADD_MAX ? add : COUNTS_ADD_MAX);
		row.SetInt("defindex", defindex);
		row.SetInt("type", type);
		counts.Push(row);
		delete row;
	}
	s_hNew[client].Clear();
	if (counts.Length > 0)
	{
		JSONObject payload = new JSONObject();
		payload.Set("counts", counts);
		TitanAPI_Emit(client, TITAN_EV_ITEMS_LOADOUT_COUNT, payload, TITAN_EV_ITEMS_LOADOUT_COUNT_FLAGS);
		delete payload;
	}
	delete counts;
}
