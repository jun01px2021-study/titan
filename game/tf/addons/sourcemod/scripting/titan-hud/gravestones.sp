// titan-hud: gravestones (#255). A player with a Gravestone Message equipped
// (snapshot `loadout.slots.gravestone`, include/titan/item-effects.inc) leaves
// a small TF2 gravestone where they die; players who aim at it read their name
// and message, where a teammate's Hud Title shows.
// - Stands TITAN_FX_GRAVESTONE_SECONDS; one per player, TITAN_FX_GRAVESTONE_CAP
//   per server (the oldest makes room), none when edicts run short; all gone at
//   a round start, a map change and a plugin unload.
// - Not solid and in no collision group that meets anything: players, shots,
//   buildings and robots pass through it.
// - Only on the map's own floor, never in or next to a spawn room, never on an
//   objective. In MvM it stands a step behind the player, clear of the revive
//   marker.
// - A Dead Ringer death leaves the same stone as a real one: a missing or a
//   different one would give the Spy away. Their real death moves it.
// - Bots never leave one, and players who turned Gravestones off get none sent.
// - The server checked the text (and Titan+ for an own one); it is checked again here.
// Off on Slender Fortress, like the title over the head.

#define GRAVE_TICK            0.25
#define GRAVE_LOG_TICKS       240     // 60 s of GRAVE_TICK
#define GRAVE_REDRAW          1.0     // while the same stone is aimed at
#define GRAVE_HOLD            1.3
#define GRAVE_RANGE           600.0
#define GRAVE_AIM_RADIUS      24.0
#define GRAVE_MIDDLE          22.0    // the stone's middle above the floor
#define GRAVE_SCALE           0.6
#define GRAVE_ROOM_CLEAR      64.0
#define GRAVE_OBJECTIVE_CLEAR 200.0
#define GRAVE_MVM_STEP        40.0

static const char g_sGraveModels[][] =
{
	"models/props_manor/gravestone_01.mdl",
	"models/props_manor/gravestone_02.mdl",
	"models/props_manor/gravestone_03.mdl",
	"models/props_manor/gravestone_04.mdl",
	"models/props_manor/gravestone_05.mdl",
	"models/props_manor/gravestone_06.mdl",
	"models/props_manor/gravestone_07.mdl",
	"models/props_manor/gravestone_08.mdl"
};

static const char g_sGraveZones[][] = { "trigger_capture_area", "func_capturezone" };

// Per player.
static char g_sGraveText[MAXPLAYERS + 1][TITAN_FX_TEXT_LEN];
static int g_iGraveColor[MAXPLAYERS + 1];
static bool g_bGraveShow[MAXPLAYERS + 1];
static int g_iGraveAimed[MAXPLAYERS + 1];       // the stone they read + 1, 0 none
static float g_flGraveDrawn[MAXPLAYERS + 1];

// Per stone.
static int g_iStoneRef[TITAN_FX_GRAVESTONE_CAP] = {INVALID_ENT_REFERENCE, ...};
static int g_iStoneOwner[TITAN_FX_GRAVESTONE_CAP];   // userid, 0 free
static float g_flStoneUntil[TITAN_FX_GRAVESTONE_CAP];
static float g_vStoneMiddle[TITAN_FX_GRAVESTONE_CAP][3];
static char g_sStoneName[TITAN_FX_GRAVESTONE_CAP][MAX_NAME_LENGTH];
static char g_sStoneText[TITAN_FX_GRAVESTONE_CAP][TITAN_FX_TEXT_LEN];
static int g_iStoneColor[TITAN_FX_GRAVESTONE_CAP];

static int g_iGravePlaced;    // since the last log line
static int g_iGraveLogTick;

void Grave_OnMapStart()
{
	for (int i = 0; i < sizeof(g_sGraveModels); i++)
	{
		PrecacheModel(g_sGraveModels[i]);
	}
	for (int stone = 0; stone < TITAN_FX_GRAVESTONE_CAP; stone++)
	{
		Grave_Remove(stone);
	}
	g_iGravePlaced = 0;
	g_iGraveLogTick = 0;
	CreateTimer(GRAVE_TICK, Timer_Gravestones, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	LogMessage("Gravestones ready: up to %d at once, %d seconds each", TITAN_FX_GRAVESTONE_CAP, TITAN_FX_GRAVESTONE_SECONDS);
}

void Grave_ResetClient(int client)
{
	g_sGraveText[client][0] = '\0';
	g_iGraveColor[client] = 0xFFFFFF;
	g_bGraveShow[client] = true;
	g_iGraveAimed[client] = 0;
}

/** Read the equipped message and the Gravestones setting (snapshot loaded, or a section of it changed). */
void Grave_Load(int client)
{
	if (!g_bApi || !Hud_IsHuman(client))
	{
		return;
	}
	char color[TITAN_FX_COLOR_LEN];
	if (TitanFx_Read(client, TITAN_FX_SLOT_GRAVESTONE, TITAN_FX_GRAVESTONE_MAX, false, color, sizeof(color),
		g_sGraveText[client], TITAN_FX_TEXT_LEN))
	{
		g_iGraveColor[client] = StringToInt(color, 16);
	}
	else
	{
		g_sGraveText[client][0] = '\0';
	}
	int value;
	g_bGraveShow[client] = !TitanAPI_GetSetting(client, "gravestones", value) || value != 0;
}

/** Take a stone away and free its place. */
static void Grave_Remove(int stone)
{
	int entity = EntRefToEntIndex(g_iStoneRef[stone]);
	g_iStoneRef[stone] = INVALID_ENT_REFERENCE;
	g_iStoneOwner[stone] = 0;
	g_flStoneUntil[stone] = 0.0;
	if (entity > MaxClients)
	{
		RemoveEntity(entity);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_iGraveAimed[client] == stone + 1)
		{
			Grave_LookAway(client);
		}
	}
}

void Grave_RemoveAll()
{
	for (int stone = 0; stone < TITAN_FX_GRAVESTONE_CAP; stone++)
	{
		Grave_Remove(stone);
	}
}

/** teamplay_round_start: the last round's stones go. */
public void Event_GraveRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	Grave_RemoveAll();
}

/** Inside a capture zone's own volume (a point's centre can be far from its edge). */
static bool Grave_InZone(const float pos[3])
{
	static const float mins[3] = { -40.0, -40.0, -16.0 };
	static const float maxs[3] = { 40.0, 40.0, 64.0 };
	for (int c = 0; c < sizeof(g_sGraveZones); c++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, g_sGraveZones[c])) != -1)
		{
			TR_ClipRayHullToEntity(pos, pos, mins, maxs, MASK_ALL, entity);
			if (TR_StartSolid() || TR_DidHit())
			{
				return true;
			}
		}
	}
	return false;
}

/** The map's own floor under `pos` (not a cart, a lift or a building) where a stone may stand. */
static bool Grave_Floor(const float pos[3], float floor[3])
{
	if (!TitanSpots_Ground(pos, floor) || TR_GetEntityIndex() != 0
		|| TitanSpots_InTrigger(floor, TITAN_SPOTS_ROOMS, GRAVE_ROOM_CLEAR))
	{
		return false;
	}
	for (int i = 0; i < g_iTitanSpotsObjectiveCount; i++)
	{
		if (GetVectorDistance(floor, g_flTitanSpotsObjectives[i]) < GRAVE_OBJECTIVE_CLEAR)
		{
			return false;
		}
	}
	return !Grave_InZone(floor);
}

/** Where the stone of a death at `pos` stands; false when it may not stand there. */
static bool Grave_Place(const float pos[3], float yaw, float floor[3])
{
	TitanSpots_ReadMap();
	if (Titan_IsMvM())
	{
		float angles[3], back[3], from[3], to[3];
		angles[1] = yaw;
		GetAngleVectors(angles, back, NULL_VECTOR, NULL_VECTOR);
		to = pos;
		to[0] -= back[0] * GRAVE_MVM_STEP;
		to[1] -= back[1] * GRAVE_MVM_STEP;
		from = pos;
		from[2] += GRAVE_MIDDLE;
		back = to;
		back[2] += GRAVE_MIDDLE;
		TR_TraceRayFilter(from, back, MASK_PLAYERSOLID, RayType_EndPoint, TitanSpots_TraceWorld);
		if (!TR_DidHit() && Grave_Floor(to, floor))
		{
			return true;
		}
	}
	return Grave_Floor(pos, floor);
}

/** player_death: the victim's stone. A Dead Ringer death is treated as a real one on purpose. */
void Grave_OnDeath(Event event)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!Hud_IsHuman(client) || g_sGraveText[client][0] == '\0' || Hud_IsSF2())
	{
		return;
	}
	float pos[3], angles[3], floor[3];
	GetClientAbsOrigin(client, pos);
	GetClientEyeAngles(client, angles);
	if (!Grave_Place(pos, angles[1], floor) || !Titan_CanSpawnEntity())
	{
		return;
	}
	int owner = GetClientUserId(client);
	int stone = Grave_PickSlot(g_iStoneOwner, g_flStoneUntil, TITAN_FX_GRAVESTONE_CAP, owner);
	Grave_Remove(stone);

	int entity = CreateEntityByName("prop_dynamic_override");
	if (!Titan_IsValidEnt(entity))
	{
		return;
	}
	DispatchKeyValue(entity, "model", g_sGraveModels[GetRandomInt(0, sizeof(g_sGraveModels) - 1)]);
	DispatchKeyValue(entity, "solid", "0");
	DispatchKeyValue(entity, "disableshadows", "1");
	DispatchKeyValue(entity, "targetname", "titan_gravestone");
	SetEntPropFloat(entity, Prop_Send, "m_flModelScale", GRAVE_SCALE);
	angles[0] = 0.0;
	angles[2] = 0.0;
	TeleportEntity(entity, floor, angles, NULL_VECTOR);
	if (!DispatchSpawn(entity))
	{
		RemoveEntity(entity);
		return;
	}
	SetEntProp(entity, Prop_Send, "m_nSolidType", 0);       // SOLID_NONE
	SetEntProp(entity, Prop_Send, "m_CollisionGroup", 1);   // debris: meets nothing
	SDKHook(entity, SDKHook_SetTransmit, Grave_Transmit);

	g_iStoneRef[stone] = EntIndexToEntRef(entity);
	g_iStoneOwner[stone] = owner;
	g_flStoneUntil[stone] = GetGameTime() + float(TITAN_FX_GRAVESTONE_SECONDS);
	g_vStoneMiddle[stone] = floor;
	g_vStoneMiddle[stone][2] += GRAVE_MIDDLE;
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	TitanFx_CopyPlain(name, g_sStoneName[stone], MAX_NAME_LENGTH);
	strcopy(g_sStoneText[stone], TITAN_FX_TEXT_LEN, g_sGraveText[client]);
	g_iStoneColor[stone] = g_iGraveColor[client];
	g_iGravePlaced++;
}

/** Players who turned Gravestones off are not sent any. */
public Action Grave_Transmit(int entity, int viewer)
{
	return viewer > 0 && viewer <= MaxClients && !g_bGraveShow[viewer] ? Plugin_Handled : Plugin_Continue;
}

/** The nearest stone `client` aims at with nothing of the map in between, or -1. */
static int Grave_AimedAt(int client)
{
	float eye[3], angles[3], dir[3];
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, angles);
	GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
	int best = -1;
	float nearest = GRAVE_RANGE;
	for (int stone = 0; stone < TITAN_FX_GRAVESTONE_CAP; stone++)
	{
		if (g_iStoneOwner[stone] == 0)
		{
			continue;
		}
		float along = Grave_LookDistance(eye, dir, g_vStoneMiddle[stone], nearest, GRAVE_AIM_RADIUS);
		if (along >= 0.0)
		{
			best = stone;
			nearest = along;
		}
	}
	if (best != -1)
	{
		TR_TraceRayFilter(eye, g_vStoneMiddle[best], MASK_SOLID_BRUSHONLY, RayType_EndPoint, TitanSpots_TraceWorld);
		if (TR_DidHit())
		{
			return -1;
		}
	}
	return best;
}

/** Clear the message, unless a teammate's Hud Title took its place on the screen. */
static void Grave_LookAway(int client)
{
	g_iGraveAimed[client] = 0;
	if (IsClientInGame(client) && g_iTarget[client] <= 0 && g_hTitleHud[client] != null)
	{
		ClearSyncHud(client, g_hTitleHud[client]);
	}
}

static void Grave_Draw(int client, int stone)
{
	int color = g_iStoneColor[stone];
	SetHudTextParams(-1.0, TITLE_HUD_Y, GRAVE_HOLD, (color >> 16) & 0xFF, (color >> 8) & 0xFF, color & 0xFF, 255, 0, 0.0,
		0.0, 0.2);
	ShowSyncHudText(client, g_hTitleHud[client], "%s\n\"%s\"", g_sStoneName[stone], g_sStoneText[stone]);
	g_iGraveAimed[client] = stone + 1;
	g_flGraveDrawn[client] = GetGameTime();
}

/** Stones whose time is up go; players who aim at one read it. */
public Action Timer_Gravestones(Handle timer)
{
	float now = GetGameTime();
	int standing = 0;
	for (int stone = 0; stone < TITAN_FX_GRAVESTONE_CAP; stone++)
	{
		if (g_iStoneOwner[stone] == 0)
		{
			continue;
		}
		if (now >= g_flStoneUntil[stone] || EntRefToEntIndex(g_iStoneRef[stone]) <= MaxClients)
		{
			Grave_Remove(stone);
			continue;
		}
		standing++;
	}
	if (++g_iGraveLogTick >= GRAVE_LOG_TICKS)
	{
		g_iGraveLogTick = 0;
		if (g_iGravePlaced > 0)
		{
			LogMessage("Gravestones: %d placed in the last minute, %d standing", g_iGravePlaced, standing);
			g_iGravePlaced = 0;
		}
	}
	if (standing == 0)
	{
		return Plugin_Continue;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Hud_IsHuman(client) || !g_bGraveShow[client] || g_hTitleHud[client] == null)
		{
			continue;
		}
		int stone = g_iTarget[client] > 0 || !Hud_NotInScore(client) ? -1 : Grave_AimedAt(client);
		if (stone == -1)
		{
			if (g_iGraveAimed[client] != 0)
			{
				Grave_LookAway(client);
			}
		}
		else if (g_iGraveAimed[client] != stone + 1 || now - g_flGraveDrawn[client] >= GRAVE_REDRAW)
		{
			Grave_Draw(client, stone);
		}
	}
	return Plugin_Continue;
}
