// titan-cosmetics: the rainbow outline of `!glow` and `!rainbow` (titantf/titan#1376): the
// setting `glow` of the account. The rainbowglow plugin, which has no source, still draws it,
// but it forgot the choice at each map change. Its command is a plain switch, so this file
// looks for the outline before it calls it. Off until a player turns it on.
// A server without that plugin draws nothing; the choice stays on the account.

#define GLOW_KEY "glow"
#define GLOW_PLUGIN "rainbowglow.smx"
/** The name that plugin gives its tf_glow. */
#define GLOW_NAME "RainbowGlow"

/** The outline is there for the account's choice, so turning that off takes it away. */
static bool s_bGlowGiven[MAXPLAYERS + 1];

void Glow_Init()
{
	AddCommandListener(Listener_Glow, "sm_glow");
	AddCommandListener(Listener_Glow, "sm_rainbow");
}

void Glow_Reset(int client)
{
	s_bGlowGiven[client] = false;
}

/** Whether the player has the rainbow outline; `other` when another plugin outlines them. */
static bool Glow_Has(int client, bool &other)
{
	other = false;
	bool rainbow = false;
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
			rainbow = true;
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

/** That plugin's own command: on when it is off, off when it is on. */
static void Glow_Switch(int client)
{
	Handle plugin = Glow_Plugin();
	if (plugin == null)
	{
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
	if (Glow_Plugin() == null || !CheckCommandAccess(client, "sm_glow", 0))
	{
		return;
	}
	if (on != 0 && (Cosmetics_NoSkinMode() || (Cosmetics_BossMode() && GetClientTeam(client) == view_as<int>(TFTeam_Blue))))
	{
		return;
	}
	bool other;
	bool has = Glow_Has(client, other);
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
	if (!Choices_TakesOver(client, GLOW_KEY) || Glow_Plugin() == null || !CheckCommandAccess(client, "sm_glow", 0))
	{
		return Plugin_Continue;
	}
	bool has = Glow_Has(client, other);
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
