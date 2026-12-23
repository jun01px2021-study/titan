// titan-players: the `fov` setting (#418), a player's field of view on every
// Titan server: 0 keeps the game's own, FOV_MIN to FOV_MAX sets it. Saved on
// the account like the other settings (!settings, the website, !fov), applied
// on join, on respawn and after a teleporter or a scope (TF2 resets it then).
// `!fov` is registered here unless another plugin owns it: on the hub,
// unrestricted_fov keeps the command and writes the same setting.

#define FOV_MIN 20
#define FOV_MAX 130

static int g_iFovWanted[MAXPLAYERS + 1];
static int g_iFovApplied[MAXPLAYERS + 1];

void Fov_Init()
{
	HookEvent("player_spawn", Event_FovSpawn, EventHookMode_Post);
}

/** After every plugin loaded: take `!fov` when nobody else has it. */
void Fov_OnAllPluginsLoaded()
{
	if (!CommandExists("sm_fov"))
	{
		RegConsoleCmd("sm_fov", Command_Fov, "Set your field of view on every server: !fov <number>, 0 = your game's own");
	}
}

void Fov_OnClientPutInServer(int client)
{
	g_iFovWanted[client] = 0;
	g_iFovApplied[client] = 0;
}

/** Reads the saved field of view (0: the game's own) when the settings load or change, and applies it. */
void Fov_Load(int client)
{
	int fov;
	if (!g_bApi || !TitanAPI_GetSetting(client, "fov", fov) || fov < FOV_MIN || fov > FOV_MAX)
	{
		fov = 0;
	}
	g_iFovWanted[client] = fov;
	Fov_Apply(client);
}

static void Fov_Set(int client, int fov)
{
	SetEntProp(client, Prop_Send, "m_iDefaultFOV", fov);
	// A scoped Sniper keeps the zoom: only the default changes until unscoped.
	if (!TF2_IsPlayerInCondition(client, TFCond_Zoomed))
	{
		SetEntProp(client, Prop_Send, "m_iFOV", fov);
	}
}

/** Puts the saved field of view on the player, or the game's own back after a reset. */
void Fov_Apply(int client)
{
	if (!Players_IsHuman(client) || !IsPlayerAlive(client))
	{
		return;
	}
	int fov = g_iFovWanted[client];
	if (fov > 0)
	{
		Fov_Set(client, fov);
	}
	else if (g_iFovApplied[client] > 0)
	{
		QueryClientConVar(client, "fov_desired", Fov_OnDesiredQueried);
	}
	g_iFovApplied[client] = fov;
}

public void Fov_OnDesiredQueried(QueryCookie cookie, int client, ConVarQueryResult result, const char[] cvarName, const char[] cvarValue)
{
	int fov = StringToInt(cvarValue);
	if (result == ConVarQuery_Okay && fov > 0 && Players_IsHuman(client) && IsPlayerAlive(client))
	{
		Fov_Set(client, fov);
	}
}

public void Event_FovSpawn(Event event, const char[] name, bool dontBroadcast)
{
	Fov_Apply(GetClientOfUserId(event.GetInt("userid")));
}

public void TF2_OnConditionAdded(int client, TFCond condition)
{
	if (condition == TFCond_TeleportedGlow)
	{
		Fov_Apply(client);
	}
}

public void TF2_OnConditionRemoved(int client, TFCond condition)
{
	if (condition == TFCond_Zoomed)
	{
		Fov_Apply(client);
	}
}

public Action Command_Fov(int client, int args)
{
	if (!Players_IsHuman(client))
	{
		return Plugin_Handled;
	}
	char arg[12];
	int fov;
	if (args != 1 || GetCmdArg(1, arg, sizeof(arg)) == 0 || StringToIntEx(arg, fov) != strlen(arg)
		|| (fov != 0 && (fov < FOV_MIN || fov > FOV_MAX)))
	{
		Players_Reply(client, "Usage: !fov <%d-%d>, or !fov 0 for your game's own.", FOV_MIN, FOV_MAX);
		return Plugin_Handled;
	}
	Titan_LoadingUntil(client, Players_SettingsReady, Fov_Save, fov, "Loading your settings");
	return Plugin_Handled;
}

static void Fov_Save(int client, any data)
{
	int fov = data;
	TitanAPI_SetSetting(client, "fov", fov);
	g_iFovWanted[client] = fov;
	Fov_Apply(client);
	if (fov == 0)
	{
		Players_Reply(client, "Your field of view is your game's own again, on every server.");
	}
	else
	{
		Players_Reply(client, "Your field of view is %d on every server.", fov);
	}
}
