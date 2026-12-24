// titan-seasonal: the snow further off (titantf/titan#1326), included by
// titan-seasonal.sp after weather_snow.sp. TF2's own flakes and the bigger ones
// both fall close to each player, so nothing came down from the sky or fell
// across the map. This is the same snow, far away:
//
// - Over the open ground: the plan of the snow boxes (snowfall.sp) keeps every
//   spot of the map with open sky over it, slopes and small yards too
//   (SnowFar_Plan). A player has one on each side of them, about 450 to 2,000
//   units off, falling from under the sky to the ground. Its flakes are bigger
//   the further off they are, so they look as small as the near ones; when the
//   player comes close, the spot goes and another takes its place.
// - Behind the buildings: one light snowfall in the 3D skybox, the small room
//   the game draws enlarged (newyear_skybox.sp finds it), if the map has one.
//
// Each spot is an env_smokestack of one player. They cannot share: the client
// keeps a smokestack falling after it is no longer sent, until the entity is
// removed, so spots that come and go would pile up past the limit
// (SnowFar_Most). For the same reason a spot is sent for a moment only: once
// its player has it, it costs neither traffic nor a transmit hook.
//
// It is on and off with the bigger flakes: titan_weather_snow, the off switch
// (snowwatch.sp), !snow and Low Performance Mode.

#define SNOWFAR_PASSES     5       // each player every fifth time of the snow timer: once a second
#define SNOWFAR_SEND       1.5     // seconds a spot is sent, from when its player first got it
#define SNOWFAR_ALL_SLOTS  (SNOWFAR_SLOTS + 1) // the last one is in the 3D skybox
#define SNOWFAR_SKY_MOVE   32.0    // room units (512 on the map): smaller moves are not sent
#define SNOWFAR_SKY_JUMP   100.0   // further than this it starts again

static SnowSpot s_FarSpots[SNOWFAR_SPOTS];
static int s_iFarSpots;
static bool s_bFarReady;            // this map's spots are found
static bool s_bFarLogged;
static bool s_bFarGiven;
static bool s_bFarSky;              // the map has a 3D skybox
static float s_flFarCam[3];
static float s_flFarScale;
static int s_iFarPass;
static int s_iFarRef[MAXPLAYERS + 1][SNOWFAR_ALL_SLOTS];
static int s_iFarEntity[MAXPLAYERS + 1][SNOWFAR_ALL_SLOTS]; // its index, for the transmit hook
static int s_iFarSpot[MAXPLAYERS + 1][SNOWFAR_SLOTS];
static float s_flFarSize[MAXPLAYERS + 1][SNOWFAR_SLOTS];
static float s_flFarSent[MAXPLAYERS + 1][SNOWFAR_ALL_SLOTS]; // when the player first got it, 0.0 = not yet
static float s_flFarSkyAt[MAXPLAYERS + 1][3];
static float s_flFarSkyUp[MAXPLAYERS + 1];

void SnowFar_OnMapStart()
{
	s_iFarSpots = 0;
	s_bFarReady = false;
	s_bFarLogged = false;
	s_bFarGiven = false;
	s_bFarSky = false;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		for (int slot = 0; slot < SNOWFAR_ALL_SLOTS; slot++)
		{
			s_iFarRef[client][slot] = INVALID_ENT_REFERENCE;
			s_iFarEntity[client][slot] = 0;
		}
	}
}

/** Keeps the spots of this map, from the ground and the sky at the corners of the snow plan's grid. */
void SnowFar_Plan(const float[] ground, const float[] sky, int columns, int rows, const float grid[3])
{
	s_iFarSpots = 0;
	for (int x = SNOWFAR_TILE / 2; x <= columns; x += SNOWFAR_TILE)
	{
		for (int y = SNOWFAR_TILE / 2; y <= rows; y += SNOWFAR_TILE)
		{
			SnowSpot spot;
			if (s_iFarSpots < SNOWFAR_SPOTS && SnowFar_Spot(ground, sky, x, y, columns, rows, spot))
			{
				spot.x = grid[0] + float(x) * SNOWBOX_CELL;
				spot.y = grid[1] + float(y) * SNOWBOX_CELL;
				s_FarSpots[s_iFarSpots++] = spot;
			}
		}
	}
	s_bFarReady = true;
}

/** The snow timer starts another round over the players. */
void SnowFar_Pass()
{
	s_iFarPass = (s_iFarPass + 1) % SNOWFAR_PASSES;
	if (s_bFarReady && !s_bFarLogged)
	{
		s_bFarLogged = true;
		SnowFar_Log();
	}
}

/** What this map has: the proof that it falls, and from how high. */
static void SnowFar_Log()
{
	s_bFarSky = Skybox_Room(s_flFarCam, s_flFarScale);
	float low = 0.0, high = 0.0, narrow = 0.0, wide = 0.0;
	for (int i = 0; i < s_iFarSpots; i++)
	{
		float over = s_FarSpots[i].over, across = s_FarSpots[i].half * 2.0;
		low = i == 0 || over < low ? over : low;
		high = over > high ? over : high;
		narrow = i == 0 || across < narrow ? across : narrow;
		wide = across > wide ? across : wide;
	}
	LogMessage("Weather: far snow on (%d spots over the open ground, %.0f to %.0f units across, falling from %.0f to %.0f units over it, %s, at most %d flakes a player: %d near, %d far, %d in the 3D skybox)",
		s_iFarSpots, narrow, wide, low, high, s_bFarSky ? "this map has a 3D skybox" : "no 3D skybox on this map",
		s_bFarSky ? SnowFar_Most() : SnowFar_Most() - SNOWFAR_SKY_FLAKES, SNOWFLAKE_MAX, SNOWFAR_SLOTS * SNOWFAR_FLAKES, s_bFarSky ? SNOWFAR_SKY_FLAKES : 0);
}

/** Keeps the far snow of a player who gets the snow around where they are (cheap when nothing changed). */
void SnowFar_Update(int client)
{
	if (!s_bFarReady || client % SNOWFAR_PASSES != s_iFarPass || !SnowFar_May(client))
	{
		return;
	}
	float eye[3];
	GetClientEyePosition(client, eye);
	int made = 0;
	for (int slot = 0; slot < SNOWFAR_SLOTS; slot++)
	{
		int entity = SnowFar_Entity(client, slot);
		if (entity != -1)
		{
			if (SnowFar_Fits(s_flFarSize[client][slot], SnowFar_Edge(s_FarSpots[s_iFarSpot[client][slot]], eye)))
			{
				SnowFar_Send(client, slot, entity);
				continue;
			}
			SnowFar_Drop(client, slot);
		}
		made += SnowFar_Give(client, slot, eye) ? 1 : 0;
	}
	if (s_bFarSky)
	{
		SnowFar_Sky(client, eye);
	}
	if (made > 0 && !s_bFarGiven)
	{
		s_bFarGiven = true;
		SnowFar_LogFirst(client, eye);
	}
}

/** The first player of the map has theirs (no name). */
static void SnowFar_LogFirst(int client, const float eye[3])
{
	int count = 0, flakes = 0;
	float near = 0.0, far = 0.0;
	for (int slot = 0; slot < SNOWFAR_SLOTS; slot++)
	{
		if (SnowFar_Entity(client, slot) == -1)
		{
			continue;
		}
		float edge = SnowFar_Edge(s_FarSpots[s_iFarSpot[client][slot]], eye);
		near = count == 0 || edge < near ? edge : near;
		far = edge > far ? edge : far;
		flakes += s_FarSpots[s_iFarSpot[client][slot]].flakes;
		count++;
	}
	LogMessage("Weather: far snow falls for the first player (%d spots %.0f to %.0f units off with %d flakes, flakes of size %.1f to %.1f, in the 3D skybox %s)",
		count, near, far, flakes, SnowFar_Size(near), SnowFar_Size(far), SnowFar_Entity(client, SNOWFAR_SLOTS) != -1 ? "too" : "none");
}

/** This player has far snow, or there is room for one more under titan_weather_snow_max. */
static bool SnowFar_May(int client)
{
	int count = 0;
	for (int other = 1; other <= MaxClients; other++)
	{
		for (int slot = 0; slot < SNOWFAR_ALL_SLOTS; slot++)
		{
			if (s_iFarEntity[other][slot] != 0)
			{
				if (other == client)
				{
					return true;
				}
				count++;
				break;
			}
		}
	}
	return count < Snow_MaxPlayers();
}

static int SnowFar_Entity(int client, int slot)
{
	int entity = EntRefToEntIndex(s_iFarRef[client][slot]);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

/** The best spot for this side of the player, else the best one anywhere that they do not have yet; -1 for none. */
static int SnowFar_Pick(int client, int side, const float eye[3])
{
	int best = -1, other = -1;
	float bestScore, otherScore;
	for (int i = 0; i < s_iFarSpots; i++)
	{
		float score = SnowFar_Score(s_FarSpots[i], eye);
		if (score < 0.0 || SnowFar_Has(client, i))
		{
			continue;
		}
		if (SnowFar_Side(s_FarSpots[i], eye) == side)
		{
			if (best == -1 || score < bestScore)
			{
				best = i;
				bestScore = score;
			}
		}
		else if (other == -1 || score < otherScore)
		{
			other = i;
			otherScore = score;
		}
	}
	return best != -1 ? best : other;
}

static bool SnowFar_Has(int client, int spot)
{
	for (int slot = 0; slot < SNOWFAR_SLOTS; slot++)
	{
		if (s_iFarEntity[client][slot] != 0 && s_iFarSpot[client][slot] == spot)
		{
			return true;
		}
	}
	return false;
}

static bool SnowFar_Give(int client, int slot, const float eye[3])
{
	s_iFarEntity[client][slot] = 0; // a round restart may have taken it
	int pick = SnowFar_Pick(client, slot, eye);
	if (pick == -1)
	{
		return false;
	}
	SnowSpot spot;
	spot = s_FarSpots[pick];
	float at[3];
	at[0] = spot.x;
	at[1] = spot.y;
	at[2] = spot.start;
	float size = SnowFar_Size(SnowFar_Edge(spot, eye));
	s_iFarSpot[client][slot] = pick;
	s_flFarSize[client][slot] = size;
	return SnowFar_Make(client, slot, at, spot.flakes, SNOWFAR_SPEED, spot.fall, spot.half, size);
}

/** The snowfall in the 3D skybox, all around the place the player sees that room from. */
static void SnowFar_Sky(int client, const float eye[3])
{
	float at[3];
	NY_RoomEye(s_flFarCam, s_flFarScale, eye, at);
	int entity = SnowFar_Entity(client, SNOWFAR_SLOTS);
	if (entity != -1)
	{
		float moved = GetVectorDistance(at, s_flFarSkyAt[client]);
		if (moved <= SNOWFAR_SKY_JUMP)
		{
			if (moved > SNOWFAR_SKY_MOVE)
			{
				s_flFarSkyAt[client] = at;
				at[2] += s_flFarSkyUp[client];
				TeleportEntity(entity, at, NULL_VECTOR, NULL_VECTOR);
				s_flFarSent[client][SNOWFAR_SLOTS] = 0.0; // send it once more
			}
			SnowFar_Send(client, SNOWFAR_SLOTS, entity);
			return;
		}
		SnowFar_Drop(client, SNOWFAR_SLOTS);
	}
	float reach = SNOWFAR_SKY_REACH;
	for (int side = 0; side < 4; side++)
	{
		float free = SnowFar_Free(at, side / 2, side % 2 == 0 ? reach : -reach);
		reach = free < reach ? free : reach;
	}
	float up = SnowFar_Free(at, 2, SNOWFAR_SKY_UP), down = SnowFar_Free(at, 2, -SNOWFAR_SKY_UP);
	if (reach < SNOWFAR_SKY_TIGHT || up < SNOWFAR_SKY_UP * 0.25)
	{
		return; // from there they look out of a hill of the room
	}
	s_flFarSkyAt[client] = at;
	s_flFarSkyUp[client] = up - 4.0;
	at[2] += s_flFarSkyUp[client];
	SnowFar_Make(client, SNOWFAR_SLOTS, at, SNOWFAR_SKY_FLAKES, SNOWFAR_SKY_SPEED, up + down, reach, SnowFar_Size(reach * 0.7));
}

/** How far it is free from `from`, `distance` units along an axis at the most. */
static float SnowFar_Free(const float from[3], int axis, float distance)
{
	float end[3];
	end = from;
	end[axis] += distance;
	TR_TraceRayFilter(from, end, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Sky_TraceWorldOnly);
	return TR_StartSolid() ? 0.0 : FloatAbs(distance) * TR_GetFraction();
}

/** The snow of `slot`: half of `half` is the ring the flakes start on, the other half their drift. */
static bool SnowFar_Make(int client, int slot, const float at[3], int flakes, float speed, float fall, float half, float size)
{
	int entity = Snow_Make(at, SnowFar_Rate(flakes, speed, fall), speed, fall, half * 0.5, half * 0.5 * speed / fall, size, 0.0);
	if (entity == -1)
	{
		return false;
	}
	// In the skybox the game would send it to everyone, without asking the hook.
	SetEntProp(entity, Prop_Data, "m_iEFlags", GetEntProp(entity, Prop_Data, "m_iEFlags") & ~SNOWFALL_SEND);
	SDKHook(entity, SDKHook_SetTransmit, Hook_SnowFarTransmit);
	s_iFarRef[client][slot] = EntIndexToEntRef(entity);
	s_iFarEntity[client][slot] = entity;
	s_flFarSent[client][slot] = 0.0;
	SnowFar_Send(client, slot, entity);
	AcceptEntityInput(entity, "TurnOn");
	return true;
}

/** Sent until its player has had it for a moment, then no more: their game goes on with it. */
static void SnowFar_Send(int client, int slot, int entity)
{
	float sent = s_flFarSent[client][slot];
	Snowfall_Send(entity, sent != 0.0 && GetGameTime() - sent > SNOWFAR_SEND ? FL_EDICT_DONTSEND : FL_EDICT_PVSCHECK);
}

public Action Hook_SnowFarTransmit(int entity, int viewer)
{
	if (viewer > 0 && viewer <= MaxClients)
	{
		for (int slot = 0; slot < SNOWFAR_ALL_SLOTS; slot++)
		{
			if (s_iFarEntity[viewer][slot] == entity)
			{
				if (s_flFarSent[viewer][slot] == 0.0)
				{
					s_flFarSent[viewer][slot] = GetGameTime();
				}
				return Plugin_Continue;
			}
		}
	}
	return Plugin_Handled;
}

static bool SnowFar_Drop(int client, int slot)
{
	int entity = SnowFar_Entity(client, slot);
	s_iFarRef[client][slot] = INVALID_ENT_REFERENCE;
	s_iFarEntity[client][slot] = 0;
	if (entity == -1)
	{
		return false;
	}
	RemoveEntity(entity);
	return true;
}

/** Takes all far snow of a player. Returns how many entities went. */
int SnowFar_Remove(int client)
{
	int gone = 0;
	for (int slot = 0; slot < SNOWFAR_ALL_SLOTS; slot++)
	{
		gone += SnowFar_Drop(client, slot) ? 1 : 0;
	}
	return gone;
}
