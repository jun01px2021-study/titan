// titan-consumables: the Launchpad (titantf/titan#277), a control point base at
// half size where the user stood, for PAD_SECONDS. Anyone on the ground on it,
// friend or foe, is thrown up at PAD_SPEED (about 560 units high) and takes no
// fall damage until they have landed. MvM robots are not thrown. One pad per
// player. fieldgear.sp calls the gate, the apply and the clean-up.

#define PAD_MODEL "models/props_gameplay/cap_point_base.mdl"
#define PAD_SOUND "misc/halloween/spell_blast_jump.wav"
#define PAD_SCALE 0.5     // the base is 203 units across
#define PAD_RADIUS 52.0   // a player's centre within this is on the pad
#define PAD_SECONDS 60.0
#define PAD_SPEED 950.0
#define PAD_HEADROOM 300.0
#define PAD_GROUND_DROP 128.0

static int s_iPadUser[MAXPLAYERS + 1]; // userid while the pad stands
static int s_iPadRef[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iPadTeam[MAXPLAYERS + 1];
static float s_flPadEnd[MAXPLAYERS + 1];
static float s_flPadPos[MAXPLAYERS + 1][3];
static bool s_bPadSpot[MAXPLAYERS + 1]; // s_flPadPos holds the checked spot of a use
static Handle s_hPadTimer[MAXPLAYERS + 1];

static float s_flLaunchedAt[MAXPLAYERS + 1]; // game time of a throw until the landing, else 0
static Handle s_hLaunchTimer;

void Pad_Precache()
{
	PrecacheModel(PAD_MODEL);
	PrecacheSound(PAD_SOUND);
}

void Pad_ResetClient(int client)
{
	Pad_End(client);
	Pad_Landed(client);
	s_bPadSpot[client] = false;
}

/** Map end: the pads go with the map and TIMER_FLAG_NO_MAPCHANGE closes the timers. */
void Pad_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iPadUser[client] = 0;
		s_iPadRef[client] = INVALID_ENT_REFERENCE;
		s_hPadTimer[client] = null;
		s_bPadSpot[client] = false;
		Pad_Landed(client);
	}
	s_hLaunchTimer = null;
}

/** Flat, fixed ground under the player with room above it and outside the spawn rooms; `out` is the floor point. */
static bool Pad_FindSpot(int client, float out[3])
{
	float start[3], end[3], normal[3];
	GetClientAbsOrigin(client, start);
	start[2] += 8.0;
	end = start;
	end[2] -= PAD_GROUND_DROP;
	TR_TraceRayFilter(start, end, MASK_PLAYERSOLID, RayType_EndPoint, Cons_TraceIgnorePlayers);
	if (!TR_DidHit() || TR_StartSolid() || TR_GetEntityIndex() != 0)
	{
		return false; // no ground, or a cart, door or building
	}
	TR_GetEndPosition(out);
	TR_GetPlaneNormal(INVALID_HANDLE, normal);
	if (normal[2] < 0.95)
	{
		return false;
	}
	float mins[3] = { -24.0, -24.0, 0.0 }, maxs[3] = { 24.0, 24.0, 82.0 };
	start = out;
	start[2] += 4.0;
	end = start;
	end[2] += PAD_HEADROOM;
	TR_TraceHullFilter(start, end, mins, maxs, MASK_PLAYERSOLID, Cons_TraceIgnorePlayers);
	if (TR_DidHit())
	{
		return false;
	}
	TitanSpots_ReadMap();
	return !TitanSpots_InTrigger(out, TITAN_SPOTS_ROOMS, 32.0) && !TitanSpots_InTrigger(out, TITAN_SPOTS_HURTS, 0.0);
}

bool Pad_CheckUsable(int client)
{
	if (s_iPadUser[client] != 0)
	{
		Titan_PrintPlain(client, "\x07FF4040Your last Launchpad still stands. The item was not consumed.");
		return false;
	}
	s_bPadSpot[client] = Pad_FindSpot(client, s_flPadPos[client]);
	if (!s_bPadSpot[client])
	{
		Titan_PrintPlain(client, "\x07FF4040A Launchpad needs flat ground with plenty of room above it, outside the spawn rooms. The item was not consumed.");
		return false;
	}
	return true;
}

/** The pad appears where the item was used. False = refund. */
bool Pad_Apply(int client)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2 || s_iPadUser[client] != 0 || !Cons_CanSpawnEntity())
	{
		return false;
	}
	if (!s_bPadSpot[client] && !Pad_FindSpot(client, s_flPadPos[client]))
	{
		return false; // the plugin was reloaded since the use
	}
	s_bPadSpot[client] = false;
	int pad = CreateEntityByName("prop_dynamic_override");
	if (pad <= MaxClients)
	{
		return false;
	}
	DispatchKeyValue(pad, "model", PAD_MODEL);
	DispatchKeyValue(pad, "solid", "0");
	DispatchKeyValue(pad, "disableshadows", "1");
	DispatchKeyValue(pad, "targetname", "titan_launchpad");
	if (!DispatchSpawn(pad))
	{
		RemoveEntity(pad);
		return false;
	}
	int team = GetClientTeam(client);
	SetEntPropFloat(pad, Prop_Send, "m_flModelScale", PAD_SCALE);
	SetEntProp(pad, Prop_Send, "m_nSkin", team - 1); // 0 neutral, 1 RED, 2 BLU
	TeleportEntity(pad, s_flPadPos[client], NULL_VECTOR, NULL_VECTOR);

	s_iPadUser[client] = GetClientUserId(client);
	s_iPadRef[client] = EntIndexToEntRef(pad);
	s_iPadTeam[client] = team;
	s_flPadEnd[client] = GetGameTime() + PAD_SECONDS;
	delete s_hPadTimer[client];
	s_hPadTimer[client] = CreateTimer(0.1, Timer_PadTick, client, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s placed a \x0700AA4CLaunchpad\x01: step on it to fly, for the next %d seconds!", name, RoundToFloor(PAD_SECONDS));
	LogMessage("Launchpad: %L placed a pad for %.0f seconds", client, PAD_SECONDS);
	return true;
}

public Action Timer_PadTick(Handle timer, int client)
{
	if (GetGameTime() >= s_flPadEnd[client] || EntRefToEntIndex(s_iPadRef[client]) <= MaxClients
		|| !Field_IsSame(client, s_iPadUser[client], s_iPadTeam[client]))
	{
		s_hPadTimer[client] = null; // this timer ends now; Pad_End must not delete it
		Pad_End(client);
		return Plugin_Stop;
	}
	float pos[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || !IsPlayerAlive(i) || GetClientTeam(i) < 2 || !(GetEntityFlags(i) & FL_ONGROUND)
			|| GetEntityMoveType(i) != MOVETYPE_WALK || (IsFakeClient(i) && Gamemode_PlayingMvM()))
		{
			continue;
		}
		GetClientAbsOrigin(i, pos);
		float dx = pos[0] - s_flPadPos[client][0], dy = pos[1] - s_flPadPos[client][1], dz = pos[2] - s_flPadPos[client][2];
		if (dx * dx + dy * dy <= PAD_RADIUS * PAD_RADIUS && dz >= -16.0 && dz <= 24.0)
		{
			Pad_Throw(i);
		}
	}
	return Plugin_Continue;
}

/** Up at PAD_SPEED, keeping the player's own run speed. */
static void Pad_Throw(int client)
{
	float velocity[3];
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	velocity[2] = PAD_SPEED;
	SetEntPropEnt(client, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
	EmitSoundToAll(PAD_SOUND, client);
	Pad_NoFallDamage(client);
}

/** No fall damage until the player has landed (also after an Air Dive and a Blast Jump, conjure.sp). */
void Pad_NoFallDamage(int client)
{
	if (s_flLaunchedAt[client] == 0.0)
	{
		SDKHook(client, SDKHook_OnTakeDamage, Pad_OnTakeDamage);
	}
	s_flLaunchedAt[client] = GetGameTime();
	if (s_hLaunchTimer == null)
	{
		s_hLaunchTimer = CreateTimer(0.2, Timer_PadLandings, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** A thrown player takes no fall damage (the world's, not a map trigger's) until the landing. */
public Action Pad_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	return (damagetype & DMG_FALL) && inflictor <= 0 ? Plugin_Handled : Plugin_Continue;
}

/** TF2 deals the fall damage in the movement tick of the landing, so it is over when a player is seen on the ground here. */
public Action Timer_PadLandings(Handle timer)
{
	bool flying = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_flLaunchedAt[client] == 0.0)
		{
			continue;
		}
		if (!IsClientInGame(client) || (GetGameTime() - s_flLaunchedAt[client] > 0.5 && (GetEntityFlags(client) & (FL_ONGROUND | FL_INWATER))))
		{
			Pad_Landed(client);
			continue;
		}
		flying = true;
	}
	if (!flying)
	{
		s_hLaunchTimer = null;
		return Plugin_Stop;
	}
	return Plugin_Continue;
}

/** The throw is over: fall damage counts again. */
void Pad_Landed(int client)
{
	if (s_flLaunchedAt[client] == 0.0)
	{
		return;
	}
	s_flLaunchedAt[client] = 0.0;
	if (IsClientInGame(client))
	{
		SDKUnhook(client, SDKHook_OnTakeDamage, Pad_OnTakeDamage);
	}
}

void Pad_End(int client)
{
	s_iPadUser[client] = 0;
	delete s_hPadTimer[client];
	Field_Kill(s_iPadRef[client]);
}
