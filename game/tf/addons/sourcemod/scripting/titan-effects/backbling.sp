// titan-effects: backblings (#332). The model of a player's Backbling item on
// their back, on all nine classes. It sits on TF2's "flag" attachment, as the
// briefcase of the supply run does (titan-missions/sidequest-supply.sp), so it
// moves with the body in every animation.
//
// Every model is one of TF2's own, so nobody downloads anything. The shop's
// copy of these rows is packages/contracts/src/backblings.ts; the test
// scripts/game/backbling.test.ts keeps the two the same.
//
// One timer puts it on and takes it off, so a spawn, another class, a loadout
// change and the end of a cloak need no code of their own. Only what must not
// wait does not: a cloak, a disguise and a death take it off at once.
//
// A disguised Spy shows none, and none of the player they copy either.

/** Seconds between two looks at every player. */
#define BACKBLING_CHECK 0.5
#define BACKBLING_ATTACHMENT "flag"
/** EF_PARENT_ANIMATES: the model moves in every frame the player does. */
#define BACKBLING_EFFECTS 0x200

/**
 * Where a model goes. On the attachment x is the player's left, y is down and z
 * is away from the back; `z` here is measured from the back itself (s_fBack).
 * The roll is always 0.
 */
enum struct BackblingRow
{
	char slug[24];      // the item's function
	char model[64];
	float scale;
	float pitch;
	float yaw;
	float x;
	float y;
	float z;
}

static const BackblingRow s_Backblings[] =
{
	{ "traffic_cone", "models/props_gameplay/orange_cone001.mdl", 0.6, -90.0, 90.0, 0.0, 14.3, 7.1 },
	{ "bucket", "models/props_2fort/metalbucket001.mdl", 0.75, -90.0, 90.0, 0.0, 12.0, 6.7 },
	{ "milk_jug", "models/props_2fort/milkjug001.mdl", 0.5, -90.0, 90.0, 0.0, 14.3, 5.7 },
	{ "wall_clock", "models/props_spytech/wall_clock.mdl", 0.75, -90.0, 90.0, 0.0, 2.0, -1.0 },
	{ "oil_drum", "models/props_2fort/oildrum.mdl", 0.5, -90.0, 90.0, 0.0, 16.7, 7.0 },
	{ "lantern", "models/props_2fort/lantern001_off.mdl", 0.65, -90.0, 90.0, 0.0, 19.3, 3.1 },
	{ "jack_o_lantern", "models/props_halloween/jackolantern_01.mdl", 0.45, -90.0, 90.0, 0.0, 13.9, 8.4 },
	{ "gargoyle", "models/props_halloween/gargoyle_backpack.mdl", 0.6, -90.0, 90.0, 0.0, 14.1, 5.2 },
	{ "great_sword", "models/weapons/c_models/c_claymore/c_claymore.mdl", 0.9, -90.0, -125.0, -9.7, -11.0, 0.3 }
};

/** From the attachment to the back of the body, by TFClassType. */
static const float s_fBack[] =
{
	0.0,  // none
	1.0,  // Scout
	-2.0, // Sniper
	-4.0, // Soldier
	-3.0, // Demoman
	2.0,  // Medic
	-3.0, // Heavy
	4.0,  // Pyro
	-5.0, // Spy
	-5.0  // Engineer
};

/** What the model on the back was made for; anything else needs a new one. */
static int s_iRow[MAXPLAYERS + 1];
static int s_iBody[MAXPLAYERS + 1];
static TFClassType s_eClass[MAXPLAYERS + 1];
static float s_fSize[MAXPLAYERS + 1];

void Backbling_Init()
{
	HookEvent("player_death", Event_BackblingDeath);
	CreateTimer(BACKBLING_CHECK, Timer_Backbling, _, TIMER_REPEAT);
}

void Backbling_OnMapStart()
{
	for (int row = 0; row < sizeof(s_Backblings); row++)
	{
		PrecacheModel(s_Backblings[row].model, true);
	}
}

/** The row of an item function, -1 when it is not listed. */
int Backbling_Find(const char[] itemFunction)
{
	for (int row = 0; row < sizeof(s_Backblings); row++)
	{
		if (StrEqual(s_Backblings[row].slug, itemFunction))
		{
			return row;
		}
	}
	return -1;
}

public void Event_BackblingDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (Effects_IsHuman(client))
	{
		Backbling_Remove(client);
	}
}

public Action Timer_Backbling(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Effects_IsHuman(client))
		{
			Backbling_Check(client);
		}
	}
	return Plugin_Continue;
}

/** A model without the attachment (a ghost, some bosses) has no back to wear it on. */
static bool Backbling_Shows(int client)
{
	return g_iBackbling[client] != -1 && IsPlayerAlive(client) && !Titan_IsHidden(client)
		&& !Effects_IsGhost(client) && LookupEntityAttachment(client, BACKBLING_ATTACHMENT) != 0;
}

/** The paint of the worn copy may have changed (Trail_OnLoadoutChanged does the same). */
void Backbling_OnLoadoutChanged(int client)
{
	int prop = EntRefToEntIndex(g_iBackblingRef[client]);
	if (prop > MaxClients)
	{
		Paint_Apply(prop, g_sBackblingPaint[client]);
	}
}

/** Puts it on, takes it off, or makes a new one for another item, class, body or size. */
static void Backbling_Check(int client)
{
	if (!Backbling_Shows(client))
	{
		Backbling_Remove(client);
		return;
	}
	if (EntRefToEntIndex(g_iBackblingRef[client]) > MaxClients && s_iRow[client] == g_iBackbling[client]
		&& s_eClass[client] == TF2_GetPlayerClass(client)
		&& s_iBody[client] == GetEntProp(client, Prop_Send, "m_nModelIndex")
		&& s_fSize[client] == GetEntPropFloat(client, Prop_Send, "m_flModelScale"))
	{
		return;
	}
	Backbling_Remove(client);
	Backbling_Put(client);
}

static void Backbling_Put(int client)
{
	if (!Titan_CanSpawnEntity())
	{
		return;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (!Titan_IsValidEnt(prop))
	{
		return;
	}
	int row = g_iBackbling[client];
	float size = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	s_iRow[client] = row;
	s_eClass[client] = TF2_GetPlayerClass(client);
	s_iBody[client] = GetEntProp(client, Prop_Send, "m_nModelIndex");
	s_fSize[client] = size;

	float pos[3], angles[3];
	GetClientAbsOrigin(client, pos);
	DispatchKeyValue(prop, "model", s_Backblings[row].model);
	DispatchKeyValue(prop, "solid", "0");
	SetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity", client);
	SetEntProp(prop, Prop_Send, "m_fEffects", BACKBLING_EFFECTS);
	TeleportEntity(prop, pos, NULL_VECTOR, NULL_VECTOR);
	DispatchSpawn(prop);
	SetEntPropFloat(prop, Prop_Send, "m_flModelScale", s_Backblings[row].scale * size);
	Titan_SetParent(client, prop, BACKBLING_ATTACHMENT);
	// With a parent these two are the place on the attachment.
	pos[0] = s_Backblings[row].x * size;
	pos[1] = s_Backblings[row].y * size;
	pos[2] = (s_Backblings[row].z + s_fBack[view_as<int>(s_eClass[client])]) * size;
	angles[0] = s_Backblings[row].pitch;
	angles[1] = s_Backblings[row].yaw;
	TeleportEntity(prop, pos, angles, NULL_VECTOR);
	Paint_Apply(prop, g_sBackblingPaint[client]);
	g_iBackblingRef[client] = EntIndexToEntRef(prop);
	SDKHook(prop, SDKHook_SetTransmit, Hook_Backbling);
}

void Backbling_Remove(int client)
{
	int prop = EntRefToEntIndex(g_iBackblingRef[client]);
	g_iBackblingRef[client] = INVALID_ENT_REFERENCE;
	if (prop > MaxClients && IsValidEntity(prop))
	{
		RemoveEntity(prop);
	}
}

/** Every player who sees the wearer from outside, without Low Performance Mode. */
public Action Hook_Backbling(int entity, int viewer)
{
	Titan_LetHookDecide(entity);
	int client = GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity");
	return Effects_IsHuman(viewer) && !g_Settings[viewer].lowPerformance && Effects_IsHuman(client)
		&& Titan_SeesFromOutside(viewer, client) ? Plugin_Continue : Plugin_Handled;
}
