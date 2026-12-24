// Hooks the events, commands and map outputs of the running mode and turns them
// into objectives. Values are read by field name: an event's own fields, arg1 to
// arg9 of a forward or command, or "name", "activator", "target" and "filter" of
// an output.

#define ARGS_MAX 9

static ArrayList s_hEvents;      // events hooked now
static ArrayList s_hCommands;    // commands listened to now
static ArrayList s_hOutputs;     // "<classname>.<Output>" hooked now
static Event s_evCurrent;        // null for a forward or command
static char s_sArgs[ARGS_MAX][MODE_VALUE_LEN];   // of an output: see Sources_OnOutput
static StringMap s_hOnce;        // what once= players got on this map: "<account> <code> <field value>"

void Sources_Init()
{
	s_hEvents = new ArrayList(ByteCountToCells(MODE_VALUE_LEN));
	s_hCommands = new ArrayList(ByteCountToCells(MODE_VALUE_LEN));
	s_hOutputs = new ArrayList(ByteCountToCells(MODE_VALUE_LEN));
	s_hOnce = new StringMap();
}

/** A new map: every course can be finished again. */
void Sources_OnMapStart()
{
	s_hOnce.Clear();
}

// Forwards of mode plugins an ini file can name. SourceMod only calls a forward
// that this plugin has a function for, so a new one needs a function here.
public Action FF2_OnBackStabbed(int boss, int bossClient, int attacker)
{
	int args[3];
	args[0] = boss;
	args[1] = bossClient;
	args[2] = attacker;
	Sources_OnForward("FF2_OnBackStabbed", args, sizeof(args));
	return Plugin_Continue;
}

/** Stop the old mode's hooks. */
void Sources_Stop()
{
	char name[MODE_VALUE_LEN];
	for (int i = 0; i < s_hEvents.Length; i++)
	{
		s_hEvents.GetString(i, name, sizeof(name));
		UnhookEvent(name, Sources_OnEvent, EventHookMode_Pre);
	}
	for (int i = 0; i < s_hCommands.Length; i++)
	{
		s_hCommands.GetString(i, name, sizeof(name));
		RemoveCommandListener(Sources_OnCommand, name);
	}
	char output[MODE_VALUE_LEN];
	for (int i = 0; i < s_hOutputs.Length; i++)
	{
		s_hOutputs.GetString(i, name, sizeof(name));
		if (Sources_SplitOutput(name, output, sizeof(output)))
		{
			UnhookEntityOutput(name, output, Sources_OnOutput);
		}
	}
	s_hEvents.Clear();
	s_hCommands.Clear();
	s_hOutputs.Clear();
}

/** Hook what the running mode's file names. Returns how many sources work here. */
int Sources_Start()
{
	int working = 0;
	ModeSource source;
	for (int i = 0; i < g_hSources.Length; i++)
	{
		g_hSources.GetArray(i, source);
		if (Sources_Hook(source))
		{
			working++;
		}
		else
		{
			LogError("%s.ini: titan-modes cannot read \"%s\" on this server.", g_Mode.id, source.name);
		}
	}
	return working;
}

static bool Sources_Hook(ModeSource source)
{
	switch (source.type)
	{
		case Source_Event:
		{
			if (s_hEvents.FindString(source.name) != -1)
			{
				return true;
			}
			// Pre: another plugin may stop the event (titan-ware does).
			if (!HookEventEx(source.name, Sources_OnEvent, EventHookMode_Pre))
			{
				return false;
			}
			s_hEvents.PushString(source.name);
			return true;
		}
		case Source_Command:
		{
			if (s_hCommands.FindString(source.name) != -1)
			{
				return true;
			}
			if (!CommandExists(source.name))   // the engine tells no listener about an unknown command
			{
				RegServerCmd(source.name, Sources_OnUnusedCommand);
			}
			if (!AddCommandListener(Sources_OnCommand, source.name))
			{
				return false;
			}
			s_hCommands.PushString(source.name);
			return true;
		}
		case Source_Output:
		{
			if (s_hOutputs.FindString(source.name) != -1)
			{
				return true;
			}
			char classname[MODE_VALUE_LEN], output[MODE_VALUE_LEN];
			strcopy(classname, sizeof(classname), source.name);
			if (!Sources_SplitOutput(classname, output, sizeof(output)))
			{
				return false;
			}
			// By class, not by entity: the map makes its entities again every round.
			HookEntityOutput(classname, output, Sources_OnOutput);
			s_hOutputs.PushString(source.name);
			return true;
		}
	}
	return GetFunctionByName(null, source.name) != INVALID_FUNCTION;
}

public Action Sources_OnEvent(Event event, const char[] name, bool dontBroadcast)
{
	if (StrEqual(name, "player_death") && (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER))
	{
		return Plugin_Continue;
	}
	Sources_Run(Source_Event, name, event);
	return Plugin_Continue;
}

public Action Sources_OnCommand(int client, const char[] command, int args)
{
	if (client != 0)   // the mode's plugin runs it as the server, never a player
	{
		return Plugin_Continue;
	}
	for (int i = 0; i < ARGS_MAX; i++)
	{
		s_sArgs[i][0] = '\0';
		if (i < args)
		{
			GetCmdArg(i + 1, s_sArgs[i], sizeof(s_sArgs[]));
		}
	}
	Sources_Run(Source_Command, command, null);
	return Plugin_Continue;
}

/** "logic_relay.OnTrigger" becomes "logic_relay" and "OnTrigger". */
static bool Sources_SplitOutput(char[] classname, char[] output, int maxlen)
{
	int dot = FindCharInString(classname, '.');
	if (dot < 1 || classname[dot + 1] == '\0')
	{
		return false;
	}
	strcopy(output, maxlen, classname[dot + 1]);
	classname[dot] = '\0';
	return true;
}

public void Sources_OnOutput(const char[] output, int caller, int activator, float delay)
{
	if (!IsValidEntity(caller))
	{
		return;
	}
	for (int i = 0; i < ARGS_MAX; i++)
	{
		s_sArgs[i][0] = '\0';
	}
	char name[MODE_VALUE_LEN];
	GetEntityClassname(caller, name, sizeof(name));
	Format(name, sizeof(name), "%s.%s", name, output);
	GetEntPropString(caller, Prop_Data, "m_iName", s_sArgs[0], sizeof(s_sArgs[]));
	IntToString(activator, s_sArgs[1], sizeof(s_sArgs[]));
	Sources_EntityField(caller, "m_target", s_sArgs[2], sizeof(s_sArgs[]));        // where a teleport leads
	Sources_EntityField(caller, "m_iFilterName", s_sArgs[3], sizeof(s_sArgs[]));   // who a trigger lets through
	Sources_Run(Source_Output, name, null);
}

static void Sources_EntityField(int entity, const char[] prop, char[] value, int maxlen)
{
	if (HasEntProp(entity, Prop_Data, prop))
	{
		GetEntPropString(entity, Prop_Data, prop, value, maxlen);
	}
}

/** The mode runs this command for other plugins and none of them is here. */
public Action Sources_OnUnusedCommand(int args)
{
	return Plugin_Handled;
}

static void Sources_OnForward(const char[] name, const int[] args, int count)
{
	for (int i = 0; i < ARGS_MAX; i++)
	{
		s_sArgs[i][0] = '\0';
		if (i < count)
		{
			IntToString(args[i], s_sArgs[i], sizeof(s_sArgs[]));
		}
	}
	Sources_Run(Source_Forward, name, null);
}

static void Sources_Run(SourceType type, const char[] name, Event event)
{
	Event outer = s_evCurrent;   // counting may fire another event
	s_evCurrent = event;
	ModeSource source;
	for (int i = 0; i < g_hSources.Length; i++)
	{
		g_hSources.GetArray(i, source);
		if (source.type == type && StrEqual(source.name, name, false))
		{
			Sources_Count(source);
		}
	}
	s_evCurrent = outer;
}

static void Sources_Field(const char[] field, char[] value, int maxlen)
{
	value[0] = '\0';
	if (s_evCurrent != null)
	{
		s_evCurrent.GetString(field, value, maxlen);
		return;
	}
	int arg = (strncmp(field, "arg", 3) == 0) ? StringToInt(field[3]) : 0;
	if (StrEqual(field, "name"))
	{
		arg = 1;
	}
	else if (StrEqual(field, "activator"))
	{
		arg = 2;
	}
	else if (StrEqual(field, "target"))
	{
		arg = 3;
	}
	else if (StrEqual(field, "filter"))
	{
		arg = 4;
	}
	if (arg >= 1 && arg <= ARGS_MAX)
	{
		strcopy(value, maxlen, s_sArgs[arg - 1]);
	}
}

static void Sources_Count(ModeSource source)
{
	bool players[MAXPLAYERS + 1], targets[MAXPLAYERS + 1];
	int target = 0;
	if (source.target.kind != Who_None)
	{
		Sources_Players(source.target, targets);
		for (int client = 1; client <= MaxClients && target == 0; client++)
		{
			target = targets[client] ? client : 0;
		}
	}
	Sources_Players(source.who, players);
	int amount = Sources_Amount(source);
	int passed = 0, counted = 0;
	char once[MODE_VALUE_LEN * 3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!players[client] || client == target || !Sources_Passes(source, client, target))
		{
			continue;
		}
		Sources_OnceKey(source, client, once, sizeof(once));
		if (once[0] != '\0' && s_hOnce.ContainsKey(once))
		{
			continue;
		}
		passed++;
		if (!Report_Objective(client, source.objective, amount, target))
		{
			continue;
		}
		counted++;
		if (once[0] != '\0')
		{
			s_hOnce.SetValue(once, true);
			LogMessage("%s: %N, counted once on this map.", once, client);
		}
	}
	// The end of a map for everybody: rare, and the one proof that it counts.
	if (passed > 0 && source.type == Source_Output && source.who.kind == Who_All)
	{
		ModeObjective entry;
		g_hObjectives.GetArray(source.objective, entry);
		LogMessage("%s: %s of \"%s\", counted for %d of %d players.", entry.code, source.name, s_sArgs[0], counted, passed);
	}
}

/** "<account> <code> <field value>" of a once= source, else "". */
static void Sources_OnceKey(ModeSource source, int client, char[] key, int maxlen)
{
	key[0] = '\0';
	if (source.once[0] == '\0')
	{
		return;
	}
	ModeObjective entry;
	g_hObjectives.GetArray(source.objective, entry);
	char value[MODE_VALUE_LEN];
	Sources_Field(source.once, value, sizeof(value));
	FormatEx(key, maxlen, "%d %s %s", GetSteamAccountID(client), entry.code, value);
}

static int Sources_Amount(ModeSource source)
{
	if (source.amount[0] == '\0')
	{
		return 1;
	}
	char value[MODE_VALUE_LEN];
	strcopy(value, sizeof(value), source.amount);
	if (!IsCharNumeric(value[0]))
	{
		Sources_Field(source.amount, value, sizeof(value));
	}
	return RoundToNearest(StringToFloat(value));
}

/** The players a who= or target= names. */
static void Sources_Players(WhoSpec who, bool players[MAXPLAYERS + 1])
{
	char value[MAXPLAYERS + 1];
	if (who.kind != Who_All)
	{
		Sources_Field(who.field, value, sizeof(value));
	}
	switch (who.kind)
	{
		case Who_UserId: Sources_Add(players, GetClientOfUserId(StringToInt(value)));
		case Who_Client: Sources_Add(players, StringToInt(value));
		case Who_Bytes:
		{
			for (int i = 0; value[i] != '\0'; i++)
			{
				Sources_Add(players, value[i] & 0xFF);
			}
		}
		default:
		{
			int team = StringToInt(value);
			for (int client = 1; client <= MaxClients; client++)
			{
				if (IsClientInGame(client) && (who.kind == Who_All || (team > 1 && GetClientTeam(client) == team)))
				{
					players[client] = true;
				}
			}
		}
	}
}

static void Sources_Add(bool players[MAXPLAYERS + 1], int client)
{
	if (client > 0 && client <= MaxClients && IsClientInGame(client))
	{
		players[client] = true;
	}
}

static bool Sources_Passes(ModeSource source, int client, int target)
{
	ModeCondition cond;
	char value[MODE_VALUE_LEN];
	for (int i = 0; i < source.condCount; i++)
	{
		g_hConditions.GetArray(source.condFirst + i, cond);
		if (strncmp(cond.field, "who.", 4) == 0)
		{
			IntToString(Sources_PlayerField(client, cond.field[4]), value, sizeof(value));
		}
		else if (strncmp(cond.field, "target.", 7) == 0)
		{
			IntToString(Sources_PlayerField(target, cond.field[7]), value, sizeof(value));
		}
		else
		{
			Sources_Field(cond.field, value, sizeof(value));
		}
		bool pass;
		switch (cond.op)
		{
			case Cond_Equal: pass = StrEqual(value, cond.value);
			case Cond_NotEqual: pass = !StrEqual(value, cond.value);
			case Cond_AtLeast: pass = value[0] != '\0' && StringToFloat(value) >= StringToFloat(cond.value);
			case Cond_AtMost: pass = value[0] != '\0' && StringToFloat(value) <= StringToFloat(cond.value);
		}
		if (!pass)
		{
			return false;
		}
	}
	return true;
}

/** alive, team, boss, bossteam, enemyboss of a player: -1 for nobody or when no plugin can say it. */
static int Sources_PlayerField(int client, const char[] field)
{
	if (client < 1)
	{
		return -1;
	}
	if (StrEqual(field, "alive"))
	{
		return IsPlayerAlive(client) ? 1 : 0;
	}
	if (StrEqual(field, "team"))
	{
		return GetClientTeam(client);
	}
	if (StrEqual(field, "boss") && GetFeatureStatus(FeatureType_Native, "FF2_GetBossIndex") == FeatureStatus_Available)
	{
		return FF2_GetBossIndex(client) >= 0 ? 1 : 0;
	}
	if (StrEqual(field, "bossteam") && GetFeatureStatus(FeatureType_Native, "FF2_GetBossTeam") == FeatureStatus_Available)
	{
		return FF2_GetBossTeam() == GetClientTeam(client) ? 1 : 0;
	}
	if (StrEqual(field, "enemyboss") && GetFeatureStatus(FeatureType_Native, "FF2_GetBossIndex") == FeatureStatus_Available)
	{
		return Sources_HasEnemyBoss(client) ? 1 : 0;
	}
	return -1;
}

/** A boss, dead or alive, is on another team. Freak Fortress 2 also plays warm-up rounds without one. */
static bool Sources_HasEnemyBoss(int client)
{
	for (int other = 1; other <= MaxClients; other++)
	{
		if (IsClientInGame(other) && GetClientTeam(other) != GetClientTeam(client) && FF2_GetBossIndex(other) >= 0)
		{
			return true;
		}
	}
	return false;
}
