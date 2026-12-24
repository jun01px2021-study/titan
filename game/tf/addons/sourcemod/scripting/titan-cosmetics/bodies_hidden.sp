// titan-cosmetics: no dead bodies for a player whose game has body physics off (titantf/titan#1946, #1453).
//
// With `cl_ragdoll_physics_enable 0`, as many FPS configs have it, TF2 takes another way to make a dead body. On that
// way it can read past the end of its own list of things to draw, and the game closes (the crash file of episode 8).
// Such a player is not sent whole bodies, on any map. Everybody else sees them. A body in pieces (an explosion) takes
// another way through the game and stays, as on Machine Attacks maps (bodies_off.sp).
//
// - The setting is asked when a player enters and at every spawn. Until the first answer they get no bodies: the ones
//   that lie there arrive with the first packet.
// - The hook is on a body only while somebody is in the game who must not get it.
//
// Log, when a player's game says so: "Dead bodies are not sent to <name>: body physics are off in their game (#1946)."

#define BODY_PHYSICS_CVAR "cl_ragdoll_physics_enable"

enum BodySend
{
	BodySend_Yes = 0,
	BodySend_Asked, // no answer yet
	BodySend_No
}

static BodySend s_BodySend[MAXPLAYERS + 1];

/** Players that are here when the plugin loads keep the bodies they have until their game answers. */
void BodiesHidden_Init()
{
	HookEvent("player_spawn", Event_BodiesHiddenSpawn);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			BodiesHidden_Ask(client);
		}
	}
}

void BodiesHidden_OnClient(int client)
{
	s_BodySend[client] = BodySend_Yes;
	if (!IsFakeClient(client))
	{
		s_BodySend[client] = BodySend_Asked;
		BodiesHidden_GuardAll();
		BodiesHidden_Ask(client);
	}
}

/** A player can change it in the console. */
public void Event_BodiesHiddenSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && IsClientInGame(client))
	{
		BodiesHidden_Ask(client);
	}
}

static void BodiesHidden_Ask(int client)
{
	if (!IsFakeClient(client) && QueryClientConVar(client, BODY_PHYSICS_CVAR, OnQuery_BodyPhysics) == QUERYCOOKIE_FAILED
		&& s_BodySend[client] == BodySend_Asked)
	{
		s_BodySend[client] = BodySend_Yes;
	}
}

public void OnQuery_BodyPhysics(QueryCookie cookie, int client, ConVarQueryResult result, const char[] cvarName, const char[] cvarValue)
{
	if (client >= 1 && client <= MaxClients && IsClientInGame(client))
	{
		BodiesHidden_Answer(client, result == ConVarQuery_Okay && StringToInt(cvarValue) == 0);
	}
}

void BodiesHidden_Answer(int client, bool physicsOff)
{
	if (physicsOff && s_BodySend[client] != BodySend_No)
	{
		LogMessage("Dead bodies are not sent to %N: body physics are off in their game (#1946).", client);
		s_BodySend[client] = BodySend_No;
		BodiesHidden_GuardAll();
	}
	else if (!physicsOff)
	{
		s_BodySend[client] = BodySend_Yes;
	}
}

/** Before any client has the body. */
void BodiesHidden_OnCreated(int entity, const char[] classname)
{
	if (!StrEqual(classname, "tf_ragdoll"))
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_BodySend[client] != BodySend_Yes && IsClientInGame(client))
		{
			BodiesHidden_Guard(entity);
			return;
		}
	}
}

/** The bodies that were made while nobody had to be kept from them. */
static void BodiesHidden_GuardAll()
{
	int body = -1;
	while ((body = FindEntityByClassname(body, "tf_ragdoll")) != -1)
	{
		BodiesHidden_Guard(body);
	}
}

static void BodiesHidden_Guard(int body)
{
	SDKUnhook(body, SDKHook_SetTransmit, Hook_BodyTransmit);
	SDKHook(body, SDKHook_SetTransmit, Hook_BodyTransmit);
	SDKUnhook(body, SDKHook_SpawnPost, BodiesHidden_LetHookDecide);
	SDKHook(body, SDKHook_SpawnPost, BodiesHidden_LetHookDecide);
	BodiesHidden_LetHookDecide(body);
}

/** The game marks a body as "always sent", and then asks no hook. It puts the mark back when it looks at the body. */
public void BodiesHidden_LetHookDecide(int body)
{
	int flags = GetEdictFlags(body);
	if (flags & FL_EDICT_ALWAYS)
	{
		SetEdictFlags(body, flags & ~FL_EDICT_ALWAYS);
	}
}

public Action Hook_BodyTransmit(int body, int client)
{
	BodiesHidden_LetHookDecide(body);
	if (client < 1 || client > MaxClients || s_BodySend[client] == BodySend_Yes)
	{
		return Plugin_Continue;
	}
	return GetEntProp(body, Prop_Send, "m_bGib") == 0 ? Plugin_Handled : Plugin_Continue;
}
