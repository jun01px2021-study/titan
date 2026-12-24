// titan-consumables: Giant Yourself (titantf/titan#1340). The user grows to
// twice their size for GIANT_SECONDS, like "Titanic" in the Titan+ body size
// menu (sm_resize): the model, its hitboxes and the collision box grow
// together (TF2's SetModelScale input); health stays as it is. Refused (not
// spent) while dead, off RED/BLU, when already resized (body size, Beast
// Soul, a giant robot) and where there is no room to grow. The size goes back
// when the time is up, on death or respawn, on disconnect and on a plugin
// unload. Normal servers and MvM only (Slots_ModeAllows). playerboss.sp (#1229)
// uses the size helpers too.

#define GIANT_SCALE 2.0
#define GIANT_SECONDS 60.0
#define GIANT_SOUND "items/powerup_pickup_strength.wav"

static int s_iGiantUserId[MAXPLAYERS + 1]; // userid while this item made the player giant
static Handle s_hGiantTimer[MAXPLAYERS + 1];

void Giant_Init()
{
	HookEvent("player_spawn", Giant_OnSpawnOrDeath);
	HookEvent("player_death", Giant_OnSpawnOrDeath);
}

void Giant_Precache()
{
	PrecacheSound(GIANT_SOUND);
}

/** TF2's own SetModelScale input: the model, hitboxes and collision box grow together. */
void Giant_SetScale(int client, float scale)
{
	char value[16];
	FormatEx(value, sizeof(value), "%.2f 0", scale);
	SetVariantString(value);
	AcceptEntityInput(client, "SetModelScale");
	SetEntPropFloat(client, Prop_Send, "m_flModelScale", scale);
}

public bool Giant_TraceWorld(int entity, int contentsMask, any data)
{
	return entity == 0 || entity > MaxClients; // the map and props: players move out of the way
}

/** The player's hull at `scale` fits where they stand. */
bool Giant_Fits(int client, float scale)
{
	float pos[3], mins[3], maxs[3];
	GetClientAbsOrigin(client, pos);
	pos[2] += 2.0;
	mins[0] = -24.0 * scale;
	mins[1] = -24.0 * scale;
	maxs[0] = 24.0 * scale;
	maxs[1] = 24.0 * scale;
	maxs[2] = 82.0 * scale;
	TR_TraceHullFilter(pos, pos, mins, maxs, MASK_PLAYERSOLID, Giant_TraceWorld, client);
	return !TR_DidHit();
}

/** Already another size: body size, Beast Soul's giant form, a giant robot. */
bool Giant_Resized(int client)
{
	return GetEntPropFloat(client, Prop_Send, "m_flModelScale") != 1.0 || TF2_IsPlayerInCondition(client, TFCond_HalloweenGiant);
}

/** Refusals before the consume: the Giant Yourself is not spent. */
bool Giant_CheckUsable(int client)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
	}
	else if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
	}
	else if (s_iGiantUserId[client] != 0 || Giant_Resized(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You are already another size. The item was not consumed.");
	}
	else if (!Giant_Fits(client, GIANT_SCALE))
	{
		Titan_PrintPlain(client, "\x07FF4040There is no room to grow here. Move to an open space and try again. The item was not consumed.");
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: giant for GIANT_SECONDS. False = refund. */
bool Giant_Apply(int client)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2 || s_iGiantUserId[client] != 0 || Giant_Resized(client)
		|| !Giant_Fits(client, GIANT_SCALE))
	{
		return false;
	}
	Giant_SetScale(client, GIANT_SCALE);
	s_iGiantUserId[client] = GetClientUserId(client);
	delete s_hGiantTimer[client];
	s_hGiantTimer[client] = CreateTimer(GIANT_SECONDS, Timer_GiantEnd, client, TIMER_FLAG_NO_MAPCHANGE);
	EmitSoundToAll(GIANT_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used \x07FF8C00Giant Yourself\x01 and is twice the size for %d seconds!", name, RoundToFloor(GIANT_SECONDS));
	LogMessage("Giant Yourself: %L grew to %.1fx for %.0f seconds", client, GIANT_SCALE, GIANT_SECONDS);
	return true;
}

/** Back to normal size when this item made the player giant. */
static void Giant_End(int client, bool tell)
{
	if (s_iGiantUserId[client] == 0)
	{
		return;
	}
	bool same = IsClientInGame(client) && GetClientUserId(client) == s_iGiantUserId[client];
	s_iGiantUserId[client] = 0;
	delete s_hGiantTimer[client];
	if (!same || GetEntPropFloat(client, Prop_Send, "m_flModelScale") != GIANT_SCALE)
	{
		return; // gone, or something else set another size since
	}
	Giant_SetScale(client, 1.0);
	if (tell && IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "Your \x07FF8C00Giant Yourself\x01 wore off.");
		LogMessage("Giant Yourself: %L is back to normal size", client);
	}
}

public Action Timer_GiantEnd(Handle timer, int client)
{
	s_hGiantTimer[client] = null; // this timer ends now; Giant_End must not delete it
	Giant_End(client, true);
	return Plugin_Stop;
}

public void Giant_OnSpawnOrDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && !(StrEqual(name, "player_death") && (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)))
	{
		Giant_End(client, false);
	}
}

void Giant_ResetClient(int client)
{
	s_iGiantUserId[client] = 0;
	delete s_hGiantTimer[client];
}

/** Map end: TIMER_FLAG_NO_MAPCHANGE already closed the timers, and the new map spawns everyone at normal size. */
void Giant_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iGiantUserId[client] = 0;
		s_hGiantTimer[client] = null;
	}
}

/** Plugin unload: everyone this item made giant goes back to normal size. */
void Giant_RemoveAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Giant_End(client, false);
	}
}
