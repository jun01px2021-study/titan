// titan-consumables: the glowing dust a disguised Spy copies (#1841). The
// enemies of the Spy see the light of the player in the disguise, in the same
// colour; the Spy and their team see none, as before. When to copy comes from
// include/titan/disguise.inc.

#define DISGUISE_TICK 0.5
#define DISGUISE_NO_LIGHT -1

/** The colour the disguise copied, kept until it ends, also when the target dies or leaves. */
static int s_iColorCopied[MAXPLAYERS + 1] = { DISGUISE_NO_LIGHT, ... };
static int s_iLightCopy[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };

void Disguise_Init()
{
	Titan_DisguiseInit(Disguise_Copy, Disguise_End);
	CreateTimer(DISGUISE_TICK, Timer_Disguise, _, TIMER_REPEAT);
}

/** TitanDisguiseCopy. */
public void Disguise_Copy(int spy, int target, bool first)
{
	int color = g_bGlowingDust[target] ? g_iLightColor[target] : DISGUISE_NO_LIGHT;
	if (color != s_iColorCopied[spy])
	{
		Disguise_Hide(spy);
		s_iColorCopied[spy] = color;
	}
	Disguise_Draw(spy);
	if (first && color != DISGUISE_NO_LIGHT)
	{
		LogMessage("Disguise: %N copies the glowing dust of %N for the enemy team: colour number %d", spy, target, color);
	}
}

/** TitanDisguiseEnd: nothing of the copied look stays. */
public void Disguise_End(int spy)
{
	Disguise_Hide(spy);
	s_iColorCopied[spy] = DISGUISE_NO_LIGHT;
}

/** Cloaked on top of the disguise: gone at once, and back from Timer_Disguise. */
void Disguise_Hide(int spy)
{
	int light = EntRefToEntIndex(s_iLightCopy[spy]);
	if (light > MaxClients && IsValidEntity(light))
	{
		RemoveEntity(light);
	}
	s_iLightCopy[spy] = INVALID_ENT_REFERENCE;
}

/** Changes of the targets, and a light that is missing: after a cloak, or when the map took it. */
public Action Timer_Disguise(Handle timer)
{
	Titan_DisguiseTick();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Titan_DisguiseOn(client) && IsClientInGame(client))
		{
			Disguise_Draw(client);
		}
	}
	return Plugin_Continue;
}

static void Disguise_Draw(int spy)
{
	if (!Titan_ShowsDisguise(spy))
	{
		Disguise_Hide(spy);
		return;
	}
	if (s_iColorCopied[spy] == DISGUISE_NO_LIGHT || EntRefToEntIndex(s_iLightCopy[spy]) > MaxClients || !Cons_HasRoom())
	{
		return;
	}
	int light = Player_CreateLight(spy, s_iColorCopied[spy]);
	if (light == -1)
	{
		return;
	}
	s_iLightCopy[spy] = EntIndexToEntRef(light);
	SetEntPropEnt(light, Prop_Data, "m_hOwnerEntity", spy);
	Disguise_SetFlags(light);
	SDKHook(light, SDKHook_SetTransmit, Hook_DisguiseTransmit);
}

/** An entity that is always sent skips the transmit hook. */
static void Disguise_SetFlags(int entity)
{
	int flags = GetEdictFlags(entity);
	if (flags & FL_EDICT_ALWAYS)
	{
		SetEdictFlags(entity, flags & ~FL_EDICT_ALWAYS);
	}
}

/** Only the enemies of the Spy get the light. */
public Action Hook_DisguiseTransmit(int entity, int viewer)
{
	Disguise_SetFlags(entity);
	int spy = GetEntPropEnt(entity, Prop_Data, "m_hOwnerEntity");
	if (!Cons_IsHuman(viewer) || spy <= 0 || spy > MaxClients || !IsClientInGame(spy)
		|| !Titan_DisguiseSentTo(spy, viewer) || !Titan_ShowsDisguise(spy))
	{
		return Plugin_Handled;
	}
	return Plugin_Continue;
}
