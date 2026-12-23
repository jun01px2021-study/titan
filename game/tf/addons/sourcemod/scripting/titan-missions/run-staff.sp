// titan-missions: the staff commands of the goal contract (run.sp), sm_startmission and
// sm_setmission, also through `sm_forcecontract goal` (sidequest-director.sp). A goal
// contract staff start is a test (#1639): it pays nothing and the MvM run is not ranked.

/** May `client` run the goal contract commands (also through sm_forcecontract)? */
bool Run_MayCommand(int client)
{
	return CheckCommandAccess(client, "sm_startmission", ADMFLAG_CONFIG);
}

public Action Command_StartMission(int client, int args)
{
	Run_StartFor(client, args >= 1);
	return Plugin_Handled;
}

/** A staff start of a random goal contract. */
void Run_StartFor(int client, bool scoring)
{
	if (Contract_IsRunning())
	{
		ReplyToCommand(client, "%sA team contract is already running (sm_forcecontract stop ends it).", TITAN_TAG_PLAIN);
		return;
	}
	g_bContractForced = true;
	Run_Start(scoring);
	Titan_MarkTestRun("a forced Team Contract");
	LogAction(client, -1, "\"%L\" started a goal contract", client);
	ReplyToCommand(client, "%sA goal contract starts in 3 seconds.", TITAN_TAG_PLAIN);
}

/** sm_setmission without a key: this map's pool in the caller's console. */
static void Run_ListPool(int client)
{
	ReplyToCommand(client, "%sUsage: sm_setmission <key>. This map's pool has %d goal contracts (listed in the console).", TITAN_TAG_PLAIN, g_hPool.Length);
	MissionDef def;
	for (int i = 0; i < g_hPool.Length; i++)
	{
		g_hPool.GetArray(i, def);
		PrintToConsole(client, "  %s  %s (%s, goal %d)%s", def.key, def.name, def.code, def.points,
			Law_CodeFitsMap(def.code) ? "" : " - not on this map");
	}
}

/**
 * sm_setmission <key>: start the pool entry `key` (single mode) through the
 * usual announcement and 3 s draw. A running one ends first, unrewarded;
 * a draw already announced takes the chosen key instead of a random one.
 */
public Action Command_SetMission(int client, int args)
{
	if (args < 1)
	{
		Run_ListPool(client);
		return Plugin_Handled;
	}
	char key[MISSION_KEY_LEN];
	GetCmdArg(1, key, sizeof(key));
	Run_SetFor(client, key);
	return Plugin_Handled;
}

/** A staff start of the pool entry `key`. */
void Run_SetFor(int client, const char[] key)
{
	int index = Run_FindPool(key);
	if (index == -1)
	{
		ReplyToCommand(client, "%sNo goal contract \"%s\" in this map's pool; sm_setmission alone lists the keys.", TITAN_TAG_PLAIN, key);
		return;
	}
	MissionDef def;
	g_hPool.GetArray(index, def);
	if (!Law_CodeFitsMap(def.code))
	{
		ReplyToCommand(client, "%s\"%s\" (%s) can't happen on this map: it has no such objective.", TITAN_TAG_PLAIN, def.name, def.code);
		return;
	}
	if (SideQuest_IsActive())
	{
		ReplyToCommand(client, "%sA team contract is already running (sm_forcecontract stop ends it).", TITAN_TAG_PLAIN);
		return;
	}
	bool replaced = Mission_IsActive();
	if (replaced)
	{
		Run_Fail("replaced by staff", true);
	}
	strcopy(g_sChosenKey, sizeof(g_sChosenKey), def.key);
	g_bContractForced = true; // after Run_Fail, which clears it
	Run_Start(false);
	Titan_MarkTestRun("a forced Team Contract");
	LogAction(client, -1, "\"%L\" set the goal contract to \"%s\" (%s, %s)%s.", client, def.name, def.key, def.code,
		replaced ? ", replacing the running one" : "");
	ReplyToCommand(client, "%sGoal contract set to %s (%s); it starts in 3 seconds.", TITAN_TAG_PLAIN, def.name, def.key);
}
