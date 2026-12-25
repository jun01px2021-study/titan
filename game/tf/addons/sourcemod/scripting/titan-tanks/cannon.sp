// titan-tanks: the cannon. A shell is TF2's own rocket with the damage and speed of a tank shell, so the hit, the blast,
// the kill and the end of the entity are TF2's. This file is the only owner of the shells: it notes each one, and
// Cannon_Clear removes what still flies when the round is won, the mode stops or the player leaves.

#define CANNON_DAMAGE 120.0
#define CANNON_SPEED 1400.0
#define CANNON_NOSE 60.0        // units in front of the player: the nose of the tank
#define CANNON_DROP 20.0        // units under the eyes
#define CANNON_RANGE 8192.0
#define CANNON_NEAR 120.0       // closer than this a shell flies where the player looks, not to the point he aims at
#define CANNON_BOT_RANGE 2500.0
#define CANNON_SHELLS 8         // of one player in the air; more than that removes his oldest
#define CANNON_FIRE_SOUND "Weapon_RPG.Single"
#define CANNON_LOADED_SOUND "weapons/rocket_reload.wav"

static int s_iShell[MAXPLAYERS + 1][CANNON_SHELLS]; // entity references; 0 is none
static int s_iNextShell[MAXPLAYERS + 1];
static bool s_bToldLoaded[MAXPLAYERS + 1];

void Cannon_Precache()
{
	PrecacheScriptSound(CANNON_FIRE_SOUND);
	PrecacheSound(CANNON_LOADED_SOUND, true);
}

/** A new tank comes with a loaded cannon. */
void Cannon_Load(int client)
{
	g_flReadyAt[client] = GetGameTime();
	s_bToldLoaded[client] = true;
}

/** He holds the attack key: one shell when the cannon is loaded. */
void Cannon_Trigger(int client)
{
	if (GetGameTime() < g_flReadyAt[client])
	{
		return;
	}
	float angles[3];
	GetClientEyeAngles(client, angles);
	Cannon_Fire(client, angles);
}

/** From the tick: tells a player once that the cannon is loaded again, and lets a bot fire at the nearest enemy it sees. */
void Cannon_Think(int client)
{
	if (GetGameTime() < g_flReadyAt[client])
	{
		return;
	}
	if (!IsFakeClient(client))
	{
		if (!s_bToldLoaded[client])
		{
			s_bToldLoaded[client] = true;
			EmitSoundToClient(client, CANNON_LOADED_SOUND);
		}
		return;
	}
	float eyes[3], at[3], to[3], angles[3];
	GetClientEyePosition(client, eyes);
	int enemy = Cannon_FindEnemy(client, eyes, at);
	if (enemy != 0)
	{
		SubtractVectors(at, eyes, to);
		GetVectorAngles(to, angles);
		Cannon_Fire(client, angles);
	}
}

/** Removes every shell of the player that still flies. */
void Cannon_Clear(int client)
{
	for (int i = 0; i < CANNON_SHELLS; i++)
	{
		Cannon_Kill(client, i);
	}
}

static void Cannon_Kill(int client, int slot)
{
	int ref = s_iShell[client][slot];
	s_iShell[client][slot] = 0;
	if (ref == 0)
	{
		return;
	}
	int shell = EntRefToEntIndex(ref);
	if (shell > MaxClients && IsValidEntity(shell))
	{
		RemoveEntity(shell);
	}
}

static void Cannon_Fire(int client, const float angles[3])
{
	if (GameRules_GetRoundState() == RoundState_Preround || !Titan_EntityRoom(TITAN_ENTITY_RESERVE))
	{
		return;
	}
	float eyes[3], ahead[3], from[3], aim[3], way[3], velocity[3];
	GetClientEyePosition(client, eyes);
	GetAngleVectors(angles, ahead, NULL_VECTOR, NULL_VECTOR);
	Cannon_Trace(client, eyes, ahead, CANNON_RANGE, aim);
	from = ahead;
	ScaleVector(from, CANNON_NOSE);
	AddVectors(eyes, from, from);
	from[2] -= CANNON_DROP;
	Cannon_Reach(client, eyes, from); // never from behind a wall
	SubtractVectors(aim, from, way);
	if (GetVectorDistance(aim, eyes) < CANNON_NEAR || NormalizeVector(way, way) < 1.0)
	{
		way = ahead;
	}

	int shell = CreateEntityByName("tf_projectile_rocket");
	if (shell <= MaxClients)
	{
		return;
	}
	int team = GetClientTeam(client);
	SetEntPropEnt(shell, Prop_Send, "m_hOwnerEntity", client);
	SetEntProp(shell, Prop_Send, "m_iTeamNum", team);
	SetEntProp(shell, Prop_Send, "m_nSkin", team - TANKS_RED);
	// TF2 keeps the damage of a rocket right after m_iDeflected.
	SetEntDataFloat(shell, GetEntSendPropOffs(shell, "m_iDeflected", true) + 4, CANNON_DAMAGE, true);
	if (!DispatchSpawn(shell))
	{
		RemoveEntity(shell);
		return;
	}
	float turn[3];
	GetVectorAngles(way, turn);
	velocity = way;
	ScaleVector(velocity, CANNON_SPEED);
	TeleportEntity(shell, from, turn, velocity);

	int slot = s_iNextShell[client];
	Cannon_Kill(client, slot);
	s_iShell[client][slot] = EntIndexToEntRef(shell);
	s_iNextShell[client] = (slot + 1) % CANNON_SHELLS;
	g_flReadyAt[client] = GetGameTime() + g_cvReload.FloatValue;
	s_bToldLoaded[client] = false;
	EmitGameSoundToAll(CANNON_FIRE_SOUND, client);
}

/** Where the line from `eyes` along `ahead` ends. */
static void Cannon_Trace(int client, const float eyes[3], const float ahead[3], float range, float end[3])
{
	end = ahead;
	ScaleVector(end, range);
	AddVectors(eyes, end, end);
	Handle trace = TR_TraceRayFilterEx(eyes, end, MASK_SHOT, RayType_EndPoint, Trace_CannonHit, client);
	TR_GetEndPosition(end, trace);
	delete trace;
}

/** Moves `to` back to the last free point on the line from `eyes`. */
static void Cannon_Reach(int client, const float eyes[3], float to[3])
{
	Handle trace = TR_TraceRayFilterEx(eyes, to, MASK_SHOT, RayType_EndPoint, Trace_CannonHit, client);
	if (TR_DidHit(trace))
	{
		float end[3], back[3];
		TR_GetEndPosition(end, trace);
		SubtractVectors(eyes, end, back);
		float room = NormalizeVector(back, back);
		ScaleVector(back, room < 8.0 ? room : 8.0);
		AddVectors(end, back, to);
	}
	delete trace;
}

/** The nearest enemy this bot sees, with the middle of his body in `at`; 0 for none. */
static int Cannon_FindEnemy(int client, const float eyes[3], float at[3])
{
	int best = 0, team = GetClientTeam(client);
	float nearest = CANNON_BOT_RANGE;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!g_bTank[i] || !Tanks_Plays(i) || GetClientTeam(i) == team)
		{
			continue;
		}
		float body[3];
		GetClientAbsOrigin(i, body);
		body[2] += RULES_BODY_MIDDLE;
		float distance = GetVectorDistance(eyes, body);
		if (distance >= nearest)
		{
			continue;
		}
		Handle trace = TR_TraceRayFilterEx(eyes, body, MASK_SHOT, RayType_EndPoint, Trace_CannonHit, client);
		bool seen = !TR_DidHit(trace) || TR_GetEntityIndex(trace) == i;
		delete trace;
		if (seen)
		{
			nearest = distance;
			best = i;
			at = body;
		}
	}
	return best;
}

/** Everything but the tank itself and its own team, which shells fly through. */
public bool Trace_CannonHit(int entity, int contentsMask, any client)
{
	if (entity == client)
	{
		return false;
	}
	return entity < 1 || entity > MaxClients || !IsClientInGame(entity) || GetClientTeam(entity) != GetClientTeam(client);
}
