// titan-cosmetics: the rainbow outline of `!glow` and `!rainbow` (titantf/titan#1376): the
// setting `glow` of the account. The rainbowglow plugin, which has no source, still draws it,
// but it forgot the choice at each map change. Its command is a plain switch, so this file
// looks for the outline before it calls it. Off until a player turns it on.
// An Idle server (#1816) does not have that plugin, so there this file draws the same outline
// itself and answers the commands. Any other server without it draws nothing; the choice stays
// on the account.

#define GLOW_KEY "glow"
#define GLOW_PLUGIN "rainbowglow.smx"
/** The name that plugin gives its tf_glow. */
#define GLOW_NAME "RainbowGlow"
/** Our own outline: seconds between two steps of the rainbow. */
#define GLOW_STEP 0.1

/** The outline is there for the account's choice, so turning that off takes it away. */
static bool s_bGlowGiven[MAXPLAYERS + 1];
/** Runs while there are outlines of our own. */
static Handle s_hGlowTimer;

void Glow_Init()
{
	AddCommandListener(Listener_Glow, "sm_glow");
	AddCommandListener(Listener_Glow, "sm_rainbow");
}

/** On an Idle server without rainbowglow the two commands are ours; on others !help leaves them out. */
public void OnConfigsExecuted()
{
	static bool registered;
	if (!TitanNoPay_Is() || Glow_Plugin() != null)
	{
		return;
	}
	if (!registered)
	{
		registered = true;
		RegConsoleCmd("sm_glow", Command_Glow, "Turn a rainbow outline around you on or off");
		RegConsoleCmd("sm_rainbow", Command_Glow, "Turn a rainbow outline around you on or off");
	}
	Glow_StartTimer();
	LogMessage("Idle server glow on: titan-cosmetics draws the outline of !glow");
}

void Glow_Reset(int client)
{
	s_bGlowGiven[client] = false;
}

/** The player's rainbow outline, -1 without one; `other` when another plugin outlines them. */
static int Glow_Find(int client, bool &other)
{
	other = false;
	int rainbow = -1;
	char name[32];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_glow")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hTarget") != client)
		{
			continue;
		}
		GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
		if (StrEqual(name, GLOW_NAME))
		{
			rainbow = entity;
		}
		else
		{
			other = true;
		}
	}
	return rainbow;
}

/** The running rainbowglow plugin, null on a server without it. */
static Handle Glow_Plugin()
{
	Handle plugin = FindPluginByFile(GLOW_PLUGIN);
	if (plugin != null && GetPluginStatus(plugin) != Plugin_Running)
	{
		plugin = null;
	}
	return plugin;
}

/** Whether this server has the outline: from that plugin or, on an Idle server, from us. */
static bool Glow_Here()
{
	return Glow_Plugin() != null || TitanNoPay_Is();
}

/** Our own outline, as rainbowglow makes it: a tf_glow that also shows through walls. */
static void Glow_Draw(int client)
{
	int glow = Titan_CanSpawnEntity() ? CreateEntityByName("tf_glow") : -1;
	if (!Titan_IsValidEnt(glow))
	{
		return;
	}
	// tf_glow finds its target by name as it spawns: the player gets one for that moment.
	char before[128], name[40];
	GetEntPropString(client, Prop_Data, "m_iName", before, sizeof(before));
	FormatEx(name, sizeof(name), "titan_glow_%d", client);
	DispatchKeyValue(client, "targetname", name);
	DispatchKeyValue(glow, "targetname", GLOW_NAME);
	DispatchKeyValue(glow, "target", name);
	DispatchKeyValue(glow, "GlowColor", "255 0 0 255");
	DispatchKeyValue(glow, "Mode", "0");
	DispatchSpawn(glow);
	DispatchKeyValue(client, "targetname", before);
	AcceptEntityInput(glow, "Enable");
	Glow_StartTimer();
}

static void Glow_StartTimer()
{
	if (s_hGlowTimer == null)
	{
		s_hGlowTimer = CreateTimer(GLOW_STEP, Timer_Glow, _, TIMER_REPEAT);
	}
}

/** The next colour of each outline of ours; one without a living player goes, a hidden player's waits. */
public Action Timer_Glow(Handle timer)
{
	char name[32];
	int entity = -1, count = 0, color[4];
	while ((entity = FindEntityByClassname(entity, "tf_glow")) != -1)
	{
		GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
		if (!StrEqual(name, GLOW_NAME))
		{
			continue;
		}
		int client = GetEntPropEnt(entity, Prop_Send, "m_hTarget");
		if (client < 1 || client > MaxClients || !IsClientInGame(client) || !IsPlayerAlive(client))
		{
			RemoveEntity(entity);
			continue;
		}
		count++;
		for (int i = 0; i < 3; i++)
		{
			color[i] = RoundToNearest(Cosine(GetGameTime() + float(client + 2 * i)) * 127.5 + 127.5);
		}
		color[3] = 255;
		SetVariantColor(color);
		AcceptEntityInput(entity, "SetGlowColor");
		AcceptEntityInput(entity, Titan_IsHidden(client) ? "Disable" : "Enable");
	}
	if (count > 0)
	{
		return Plugin_Continue;
	}
	s_hGlowTimer = null;
	return Plugin_Stop;
}

/** On when it is off, off when it is on: that plugin's own command, else our own outline. */
static void Glow_Switch(int client)
{
	Handle plugin = Glow_Plugin();
	if (plugin == null)
	{
		bool other;
		int glow = Glow_Find(client, other);
		if (glow != -1)
		{
			RemoveEntity(glow);
		}
		else if (IsPlayerAlive(client))
		{
			Glow_Draw(client);
		}
		return;
	}
	Function toggle = GetFunctionByName(plugin, "Command_Rainbow");
	if (toggle != INVALID_FUNCTION)
	{
		Call_StartFunction(plugin, toggle);
		Call_PushCell(client);
		Call_PushCell(0);
		Call_Finish();
	}
}

/** The account's choice on the player: `spawn` one frame after a spawn, else after a change. */
void Glow_Sync(int client, bool spawn)
{
	int on;
	if (!IsClientInGame(client) || !IsPlayerAlive(client) || !Choices_Get(client, GLOW_KEY, on)
		|| (on != 0 ? s_bGlowGiven[client] && !spawn : !s_bGlowGiven[client]))
	{
		return;
	}
	if (!Glow_Here() || !CheckCommandAccess(client, "sm_glow", 0))
	{
		return;
	}
	if (on != 0 && (Cosmetics_NoSkinMode() || (Cosmetics_BossMode() && GetClientTeam(client) == view_as<int>(TFTeam_Blue))))
	{
		return;
	}
	bool other;
	bool has = Glow_Find(client, other) != -1;
	if (other)
	{
		return;
	}
	if (has != (on != 0))
	{
		Glow_Switch(client);
	}
	s_bGlowGiven[client] = on != 0;
}

public Action Listener_Glow(int client, const char[] command, int args)
{
	int on;
	bool other;
	if (!Choices_TakesOver(client, GLOW_KEY) || !Glow_Here() || !CheckCommandAccess(client, "sm_glow", 0))
	{
		return Plugin_Continue;
	}
	bool has = Glow_Find(client, other) != -1;
	if (other)
	{
		return Plugin_Continue;
	}
	Choices_Get(client, GLOW_KEY, on);
	// What the player sees decides; while dead there is nothing to see but the choice.
	bool alive = IsPlayerAlive(client);
	bool want = alive ? !has : on == 0;
	// First, so that the change of the setting does not switch the outline a second time.
	s_bGlowGiven[client] = want && alive;
	TitanAPI_SetSetting(client, GLOW_KEY, want ? 1 : 0);
	if (has != want && (alive || !want))
	{
		Glow_Switch(client);
	}
	Cosmetics_Reply(client, want ? "Your glow is on, on every titan.tf server that has it." : "Your glow is off.");
	return Plugin_Stop;
}

/** Only on an Idle server, and only when Listener_Glow could not answer. */
public Action Command_Glow(int client, int args)
{
	if (Cosmetics_IsHuman(client))
	{
		Cosmetics_Reply(client, Choices_TakesOver(client, GLOW_KEY)
			? "You cannot change your glow right now."
			: "Your settings are still loading. Try again in a few seconds.");
	}
	return Plugin_Handled;
}
