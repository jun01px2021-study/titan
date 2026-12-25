// titan-consumables: the Haunt Ticket (titantf/titan#935). Until the map ends, a
// see-through ghost floats where the user died, for HAUNT_SECONDS at most and never
// past their respawn.
//
// The user really is dead the whole time. Their respawn, the alive counts of Arena
// and the round are not touched, and nothing of them can attack, take damage, set
// off a trigger, capture or pick something up. The ghost is a prop without
// collision: players, shots and projectiles go through it.
//
// Their view stays the one of any dead player, and the ghost cannot be steered:
// dead players may only watch their own team (mp_forcecamera 1), so a ghost that
// flies around with the view of its user would show them the enemies.
//
// A Dead Ringer raises a ghost too, or the missing one would give the Spy away. That
// one is gone when the Spy is visible again.
//
// Off in MvM, Attack on Teufort, Dodgeball and the special modes (Field_ModeAllows).
// A ghost ends with its time, the respawn, a change of team, the user leaving, the
// round, the map and the plugin. HAUNT_MAX ghosts at once on the server.
#include <titan/common/worldtext>

#define HAUNT_SECONDS 30.0
#define HAUNT_MAX 8
#define HAUNT_TICK 0.5
#define HAUNT_RADIUS 70.0     // of the circle it floats in
#define HAUNT_TURN 0.6        // radians per second
#define HAUNT_SPEED 90.0      // units per second at most
#define HAUNT_ALPHA 140
#define HAUNT_NAME_HEIGHT 100.0
#define HAUNT_NAME_SIZE 7.0
#define HAUNT_MODEL "models/props_halloween/ghost.mdl"
#define HAUNT_PUFF "ghost_appearation"

static const char s_sHauntSounds[][] = {
	"vo/halloween_moan1.mp3",
	"vo/halloween_moan2.mp3",
	"vo/halloween_moan3.mp3",
	"vo/halloween_moan4.mp3",
};

/* RED and BLU: the ghost, and the name over it with this alpha. */
static const int s_iHauntTints[2][4] = {
	{ 255, 170, 160, 220 },
	{ 165, 205, 255, 220 },
};

static bool s_bHaunt[MAXPLAYERS + 1];       // has a ticket on for this map
static int s_iHauntCount[MAXPLAYERS + 1];   // ghosts so far, for the log
static int s_iHauntRef[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static bool s_bHauntUp[MAXPLAYERS + 1];
static bool s_bHauntFeign[MAXPLAYERS + 1];  // of a Dead Ringer
static int s_iHauntTeam[MAXPLAYERS + 1];
static float s_flHauntSince[MAXPLAYERS + 1];
static float s_flHauntPhase[MAXPLAYERS + 1]; // where on the circle it starts
static float s_flHauntHome[MAXPLAYERS + 1][3];
static Handle s_hHauntTimer;

/** Its own hook: Field_OnDeath leaves out the Dead Ringer. */
void Haunt_Init()
{
	HookEvent("player_death", Haunt_OnDeath);
}

void Haunt_Precache()
{
	PrecacheModel(HAUNT_MODEL);
	Titan_PrecacheParticle(HAUNT_PUFF);
	for (int i = 0; i < sizeof(s_sHauntSounds); i++)
	{
		PrecacheSound(s_sHauntSounds[i]);
	}
}

/** Refusals before the consume: the Haunt Ticket is not spent. */
bool Haunt_CheckUsable(int client)
{
	if (s_bHaunt[client])
	{
		Titan_PrintPlain(client, "\x07FF4040Your Haunt Ticket is on until the map ends. The item was not consumed.");
		return false;
	}
	return true;
}

/** Applied consume. False = refund. */
bool Haunt_Apply(int client)
{
	if (s_bHaunt[client])
	{
		return false;
	}
	s_bHaunt[client] = true;
	s_iHauntCount[client] = 0;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s has a \x07008EC1Haunt Ticket\x01: their ghost floats where they die on this map!", name);
	LogMessage("Haunt Ticket: %L has one on", client);
	return true;
}

public void Haunt_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!Cons_IsHuman(client) || !s_bHaunt[client] || GetClientTeam(client) < 2)
	{
		return;
	}
	Haunt_End(client, "the user died again");
	int up = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		up += s_bHauntUp[i] ? 1 : 0;
	}
	if (up >= HAUNT_MAX || !Cons_HasRoom())
	{
		LogMessage("Haunt Ticket: no ghost for %L, %d are up or the server is too full", client, up);
		return;
	}
	Haunt_Raise(client, (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0);
}

static void Haunt_Raise(int client, bool feign)
{
	int ghost = CreateEntityByName("prop_dynamic_override");
	if (ghost <= MaxClients)
	{
		return;
	}
	float angles[3], turn[3];
	GetClientAbsOrigin(client, s_flHauntHome[client]);
	s_flHauntHome[client][2] += 24.0;
	s_flHauntPhase[client] = GetRandomFloat(0.0, 2.0 * FLOAT_PI);
	angles[1] = RadToDeg(s_flHauntPhase[client]) + 90.0; // the way the circle goes
	turn[1] = RadToDeg(HAUNT_TURN);
	DispatchKeyValue(ghost, "model", HAUNT_MODEL);
	DispatchKeyValue(ghost, "solid", "0");
	DispatchKeyValue(ghost, "disableshadows", "1");
	DispatchKeyValue(ghost, "DefaultAnim", "idle");
	TeleportEntity(ghost, s_flHauntHome[client], angles, NULL_VECTOR);
	if (!DispatchSpawn(ghost))
	{
		RemoveEntity(ghost);
		return;
	}
	int team = GetClientTeam(client);
	int tint = team == view_as<int>(TFTeam_Blue) ? 1 : 0;
	SetEntityRenderMode(ghost, RENDER_TRANSCOLOR);
	SetEntityRenderColor(ghost, s_iHauntTints[tint][0], s_iHauntTints[tint][1], s_iHauntTints[tint][2], HAUNT_ALPHA);
	SetEntityMoveType(ghost, MOVETYPE_NOCLIP); // moved by the engine, like the ducks of titan-seasonal
	SetEntPropVector(ghost, Prop_Data, "m_vecAngVelocity", turn);
	Titan_KillEntityIn(ghost, HAUNT_SECONDS + 5.0); // also when the plugin is gone by then
	char label[MAX_NAME_LENGTH];
	GetClientName(client, label, sizeof(label));
	Titan_CreateWorldText(ghost, label, HAUNT_NAME_HEIGHT, HAUNT_NAME_SIZE, s_iHauntTints[tint]); // goes with the ghost

	s_iHauntRef[client] = EntIndexToEntRef(ghost);
	s_bHauntUp[client] = true;
	s_bHauntFeign[client] = feign;
	s_iHauntTeam[client] = team;
	s_flHauntSince[client] = GetGameTime();
	s_iHauntCount[client]++;
	Cons_Particle(s_flHauntHome[client], HAUNT_PUFF, 3.0);
	EmitSoundToAll(s_sHauntSounds[GetRandomInt(0, sizeof(s_sHauntSounds) - 1)], ghost, SNDCHAN_AUTO, SNDLEVEL_NORMAL, SND_NOFLAGS, 0.5);
	Haunt_Steer(client, ghost);
	if (s_hHauntTimer == null)
	{
		s_hHauntTimer = CreateTimer(HAUNT_TICK, Timer_Haunt, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	LogMessage("Haunt Ticket: ghost %d of %L is up at %.0f %.0f %.0f", s_iHauntCount[client], client,
		s_flHauntHome[client][0], s_flHauntHome[client][1], s_flHauntHome[client][2]);
}

public Action Timer_Haunt(Handle timer)
{
	bool any = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!s_bHauntUp[client])
		{
			continue;
		}
		int ghost = EntRefToEntIndex(s_iHauntRef[client]);
		if (ghost <= MaxClients || !IsClientInGame(client))
		{
			Haunt_End(client, "the ghost or its user is gone");
		}
		else if (GetClientTeam(client) != s_iHauntTeam[client])
		{
			Haunt_End(client, "the user changed teams");
		}
		else if (GetGameTime() - s_flHauntSince[client] >= HAUNT_SECONDS)
		{
			Haunt_End(client, "the time is up");
		}
		else if (IsPlayerAlive(client) && (!s_bHauntFeign[client] || !TF2_IsPlayerInCondition(client, TFCond_Cloaked)))
		{
			Haunt_End(client, "the user is back");
		}
		else
		{
			Haunt_Steer(client, ghost);
			any = true;
		}
	}
	if (!any)
	{
		s_hHauntTimer = null;
		return Plugin_Stop;
	}
	return Plugin_Continue;
}

/** Push the ghost to its next place on the circle, on this side of the walls. */
static void Haunt_Steer(int client, int ghost)
{
	float time = GetGameTime() - s_flHauntSince[client] + HAUNT_TICK;
	float angle = s_flHauntPhase[client] + time * HAUNT_TURN;
	float home[3], to[3], pos[3], velocity[3];
	home = s_flHauntHome[client];
	to[0] = home[0] + Cosine(angle) * HAUNT_RADIUS;
	to[1] = home[1] + Sine(angle) * HAUNT_RADIUS;
	to[2] = home[2] + 16.0 + 12.0 * Sine(time * 1.3);
	TR_TraceRayFilter(home, to, MASK_SOLID, RayType_EndPoint, Cons_TraceIgnorePlayers);
	if (TR_DidHit())
	{
		TR_GetEndPosition(pos);
		for (int i = 0; i < 3; i++)
		{
			to[i] = home[i] + (pos[i] - home[i]) * 0.6;
		}
	}
	GetEntPropVector(ghost, Prop_Data, "m_vecAbsOrigin", pos);
	SubtractVectors(to, pos, velocity);
	ScaleVector(velocity, 1.0 / HAUNT_TICK);
	float speed = GetVectorLength(velocity);
	if (speed > HAUNT_SPEED)
	{
		ScaleVector(velocity, HAUNT_SPEED / speed);
	}
	TeleportEntity(ghost, NULL_VECTOR, NULL_VECTOR, velocity);
}

/** Take the ghost of this user away. The ticket stays on. */
static void Haunt_End(int client, const char[] reason)
{
	if (!s_bHauntUp[client])
	{
		return;
	}
	s_bHauntUp[client] = false;
	int ghost = EntRefToEntIndex(s_iHauntRef[client]);
	if (ghost > MaxClients)
	{
		float pos[3];
		GetEntPropVector(ghost, Prop_Data, "m_vecAbsOrigin", pos);
		Cons_Particle(pos, HAUNT_PUFF, 3.0);
	}
	Field_Kill(s_iHauntRef[client]);
	LogMessage("Haunt Ticket: the ghost of slot %d is gone after %.0f seconds (%s)", client, GetGameTime() - s_flHauntSince[client], reason);
}

/** Also a new class. */
void Haunt_OnSpawn(int client)
{
	Haunt_End(client, "the user is back");
}

/** A round started or ended, or the plugin is unloaded. */
void Haunt_RemoveAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Haunt_End(client, "the round changed or the plugin was unloaded");
	}
}

void Haunt_ResetClient(int client)
{
	Haunt_End(client, "the user left");
	if (s_bHaunt[client])
	{
		s_bHaunt[client] = false;
		LogMessage("Haunt Ticket: over for slot %d after %d ghosts, the user left or the map ended", client, s_iHauntCount[client]);
	}
}

/** The ghosts go with the map and TIMER_FLAG_NO_MAPCHANGE closes the timer. */
void Haunt_OnMapEnd()
{
	s_hHauntTimer = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bHauntUp[client] = false;
		s_iHauntRef[client] = INVALID_ENT_REFERENCE;
		Haunt_ResetClient(client);
	}
}
