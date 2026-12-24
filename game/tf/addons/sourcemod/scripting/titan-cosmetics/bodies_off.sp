// titan-cosmetics: no dead bodies on Machine Attacks maps (titantf/titan#1453).
//
// A player's game crashed on episode 8 while it made a dead body: TF2 read past
// the end of its own list of things to draw. That is a fault in the game, so
// these maps keep whole bodies away from it. A body in pieces (an explosion)
// takes another way through the game and stays. Death Ragdolls and the gold and
// ice statues do not show there. To end this: remove this file and its calls.
// On other maps only a player with body physics off gets none (bodies_hidden.sp).
//
// - A death by damage: the body goes in the frame it was made, so no client
//   ever gets it.
// - A death without damage (`kill`, a robot the game removes): the body goes at
//   the next frame. When it was made while the server's frame ran, clients had
//   it for that one frame.
//
// Log, at the start of such a map: "Dead bodies are off on this map (#1453)."

#include "titan-cosmetics/bodies_hidden.sp"

static bool s_bBodiesOff;
static bool s_bBodyDue[MAXPLAYERS + 1];

void BodiesOff_Init()
{
	BodiesHidden_Init();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			BodiesOff_Hook(client);
		}
	}
}

void BodiesOff_OnMapStart()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	BodiesOff_Set(strncmp(map, "mvm_ma_", 7, false) == 0);
}

void BodiesOff_Set(bool off)
{
	s_bBodiesOff = off;
	if (off)
	{
		LogMessage("Dead bodies are off on this map (#1453).");
	}
}

/** Robots too. */
void BodiesOff_OnClient(int client)
{
	BodiesHidden_OnClient(client);
	BodiesOff_Hook(client);
}

static void BodiesOff_Hook(int client)
{
	s_bBodyDue[client] = false;
	SDKHook(client, SDKHook_OnTakeDamagePost, BodiesOff_OnTakeDamagePost);
}

/** player_death, before the engine makes the body. True when this death leaves no whole body: no look for it either. */
bool BodiesOff_OnDeath(int victim)
{
	if (!s_bBodiesOff)
	{
		return false;
	}
	s_bBodyDue[victim] = true;
	RequestFrame(Frame_BodiesOff, GetClientUserId(victim));
	return true;
}

/** The end of the damage that killed: the body was made in this frame, no client has it yet. */
public void BodiesOff_OnTakeDamagePost(int victim, int attacker, int inflictor, float damage, int damagetype)
{
	if (s_bBodyDue[victim])
	{
		s_bBodyDue[victim] = false;
		BodiesOff_Remove(victim);
	}
}

/** A death without damage, and a statue that was made since. */
public void Frame_BodiesOff(int userid)
{
	int victim = GetClientOfUserId(userid);
	if (victim != 0)
	{
		s_bBodyDue[victim] = false;
		BodiesOff_Remove(victim);
	}
}

/** Remove the whole bodies of `victim`, a Dead Ringer's fake one too. */
static void BodiesOff_Remove(int victim)
{
	int body = -1;
	while ((body = FindEntityByClassname(body, "tf_ragdoll")) != -1)
	{
		if (GetEntPropEnt(body, Prop_Send, "m_hPlayer") == victim && GetEntProp(body, Prop_Send, "m_bGib") == 0)
		{
			RemoveEntity(body);
		}
	}
}
