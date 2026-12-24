// titan-seasonal: the fireworks in the sky (titantf/titan#1768): inside the 3D
// skybox, where the first fireworks (#1328) played too. The game draws that
// room 16 times as big, so a burst there fills a part of the sky and is seen
// from the whole map (newyear_skybox_pure.sp has the sums).
//
//   - Most shells climb and burst in there (newyear_volley.sp), and so do the
//     big bursts aimed at a player who has the sky in view.
//   - A spot is always one somebody sees: their view that way ends on the map's
//     sky, and there is room for it inside the skybox, off its walls and models.
//   - Whoever sees it gets the particles, from their own budget
//     (newyear_fx.sp); the boom is for everyone, softer without the view.
//   - A map without a sky_camera has the big balls of newyear_near.sp instead.

#define SKYBOX_FAR      32000.0
#define SKYBOX_TRIES    4
#define SKYBOX_HIGHER   20.0    // degrees further up from the third try on: over the roofs of a street or a yard
#define SKYBOX_VIEWERS  8       // players tried for a shell: some stand under a roof

static bool s_bSkyboxLooked;
static bool s_bSkybox;
static float s_flSkyboxCam[3];
static float s_flSkyboxScale;
static int s_iSkyboxViewer;     // whose turn it is to have a shell in view
static int s_iSkyboxAims;

// For the log, by NYFx_Set: the bursts in the room, how far from the eyes of the ones who saw them, and where.
static int s_iSkyBursts[2];
static int s_iSkySeen[2];
static float s_flSkySum[2];
static float s_flSkyNearest[2];
static float s_flSkyFarthest[2];
static float s_flSkyLow[2][3];
static float s_flSkyHigh[2][3];
static int s_iSkyBalls[2];      // big balls over the players instead (newyear_near.sp)
static int s_iSkyLooks[2];      // times a player was looked at for a burst up there
static int s_iSkyFound[2];      // and had the sky in view
static bool s_bSkyBots[2];      // bots watched: a test on an empty server

void Skybox_OnMapStart()
{
	s_bSkyboxLooked = false;
	s_bSkybox = false;
}

/** This map has a 3D skybox. */
static bool Skybox_Has()
{
	if (s_bSkyboxLooked)
	{
		return s_bSkybox;
	}
	s_bSkyboxLooked = true;
	int camera = FindEntityByClassname(-1, "sky_camera");
	if (camera == -1) // it has no edict, so its number may be a negative reference
	{
		LogMessage("fireworks: no 3D skybox on this map, big bursts over the players instead");
		return false;
	}
	GetEntPropVector(camera, Prop_Data, "m_vecAbsOrigin", s_flSkyboxCam);
	s_flSkyboxScale = HasEntProp(camera, Prop_Data, "m_skyboxData.scale") ? float(GetEntProp(camera, Prop_Data, "m_skyboxData.scale")) : NY_SKY_SCALE;
	if (s_flSkyboxScale < 1.0)
	{
		s_flSkyboxScale = NY_SKY_SCALE;
	}
	s_bSkybox = true;
	LogMessage("fireworks: in the 3D skybox at %.0f %.0f %.0f, scale %.0f", s_flSkyboxCam[0], s_flSkyboxCam[1], s_flSkyboxCam[2], s_flSkyboxScale);
	return true;
}

/** The middle and the scale of this map's 3D skybox, for the far snow too (weather_snow_far.sp); false without one. */
bool Skybox_Room(float cam[3], float &scale)
{
	if (!Skybox_Has())
	{
		return false;
	}
	cam = s_flSkyboxCam;
	scale = s_flSkyboxScale;
	return true;
}

/** Looking from `eye` along `dir`, the map ends in sky with the 3D skybox behind it. */
static bool Skybox_Behind(const float eye[3], const float dir[3])
{
	float end[3];
	Volley_Along(eye, dir, SKYBOX_FAR, end);
	TR_TraceRayFilter(eye, end, MASK_SOLID_BRUSHONLY, RayType_EndPoint, NYFx_TraceView);
	if (TR_StartSolid() || !TR_DidHit())
	{
		return false;
	}
	int flags = TR_GetSurfaceFlags();
	return (flags & SURF_SKY) != 0 && (flags & SURF_SKY2D) == 0;
}

/** The direction in which `client` sees `spot` of the room, and their eyes. */
void Skybox_Sight(int client, const float spot[3], float eye[3], float dir[3])
{
	GetClientEyePosition(client, eye);
	NY_RoomSight(s_flSkyboxCam, s_flSkyboxScale, eye, spot, dir);
}

/** The players who see `spot` of the room; with `planned`, not the ones ahead of their plan. */
static int Skybox_Seeing(const float spot[3], bool planned, int[] clients)
{
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Volley_Watches(client) || (planned && NYFx_BigAhead(client)))
		{
			continue;
		}
		float eye[3], dir[3];
		Skybox_Sight(client, spot, eye, dir);
		if (Skybox_Behind(eye, dir))
		{
			clients[count++] = client;
		}
	}
	return count;
}

/** Skybox_Look, counted for the log: a map whose players stand under roofs has few bursts up there. */
static bool Skybox_Spot(int client, float turned, float spot[3])
{
	int set = NYFx_Set(g_nNYShow);
	bool found = Skybox_Look(client, turned, spot);
	s_iSkyLooks[set]++;
	s_iSkyFound[set] += found ? 1 : 0;
	return found;
}

/** A spot of the room in view of `client`, `turned` degrees from where they look; false when they see no sky there or the room is too small. */
static bool Skybox_Look(int client, float turned, float spot[3])
{
	float eye[3], look[3], from[3];
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, look);
	NY_RoomEye(s_flSkyboxCam, s_flSkyboxScale, eye, from);
	for (int attempt = 0; attempt < SKYBOX_TRIES; attempt++)
	{
		float up, aside, away, angles[3], dir[3], end[3];
		NY_Aim(s_iSkyboxAims++, up, aside, away);
		angles[0] = -up - (attempt >= 2 ? SKYBOX_HIGHER : 0.0) + GetRandomFloat(-4.0, 4.0);
		angles[1] = look[1] + turned + aside + GetRandomFloat(-8.0, 8.0);
		GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
		if (!Skybox_Behind(eye, dir))
		{
			continue;
		}
		Volley_Along(from, dir, NY_SKY_FAR + NY_SKY_WALL, end);
		TR_TraceRayFilter(from, end, MASK_SOLID, RayType_EndPoint, NYFx_TraceView);
		if (TR_StartSolid())
		{
			return false; // they look from inside a hill of the room
		}
		float room = NY_SKY_FAR + NY_SKY_WALL;
		if (TR_DidHit())
		{
			TR_GetEndPosition(end);
			room = GetVectorDistance(from, end);
		}
		float reach = NY_SkyReach(room, away);
		if (reach > 0.0)
		{
			Volley_Along(from, dir, reach, spot);
			return true;
		}
	}
	return false;
}

/** A big burst in the sky in front of `client`; false when they do not see it. */
bool Skybox_Aim(int client, int kind)
{
	float spot[3];
	if (!Skybox_Has() || !Skybox_Spot(client, 0.0, spot))
	{
		return false;
	}
	Skybox_Burst(spot, kind, false);
	return true;
}

/** Where a shell climbs inside the room, in view of the next player who sees sky, every fourth on any side of them. */
bool Skybox_ShellSpot(float from[3], float top[3])
{
	if (!Skybox_Has())
	{
		return false;
	}
	int viewers = 0;
	for (int n = 0; n < MaxClients && viewers < SKYBOX_VIEWERS; n++)
	{
		s_iSkyboxViewer = s_iSkyboxViewer % MaxClients + 1;
		if (!Volley_Watches(s_iSkyboxViewer))
		{
			continue;
		}
		viewers++;
		if (!Skybox_Spot(s_iSkyboxViewer, s_iSkyboxAims % 4 != 3 ? 0.0 : GetRandomFloat(-180.0, 180.0), top))
		{
			continue;
		}
		from = top;
		from[2] -= NY_SKY_CLIMB;
		TR_TraceRayFilter(top, from, MASK_SOLID, RayType_EndPoint, NYFx_TraceView);
		if (TR_DidHit())
		{
			TR_GetEndPosition(from);
			from[2] += 8.0;
		}
		return top[2] - from[2] >= 32.0;
	}
	return false;
}

/** The flare of shell `slot` climbs inside the room, for the players who will see it burst. */
void Skybox_Launch(int slot, const float from[3], const float top[3], int ticks)
{
	int clients[MAXPLAYERS + 1];
	int count = Skybox_Seeing(top, false, clients);
	Flare_Launch(slot, from, top[2] - from[2], ticks, clients, count);
	NYFx_SkySound(NY_SOUND_LAUNCH, top, clients, count);
}

/** A burst inside the room with its flash and its boom; a `shell` is heard by everyone. */
void Skybox_Burst(const float spot[3], int kind, bool shell)
{
	int clients[MAXPLAYERS + 1];
	int count = Skybox_Seeing(spot, !shell, clients);
	bool sees[MAXPLAYERS + 1];
	count = NYFx_Give(spot, kind, clients, count, true, true);
	if (count > 0)
	{
		Skybox_CountBurst(spot);
	}
	for (int i = 0; i < count; i++)
	{
		sees[clients[i]] = true;
		g_iNYBigOwed[clients[i]]--;
		Skybox_CountSeen(clients[i], spot);
		float eye[3], dir[3], light[3];
		Skybox_Sight(clients[i], spot, eye, dir);
		Volley_Along(eye, dir, 300.0, light);
		Near_Light(light, clients[i]); // the sky lights up the ground around them
	}
	if (!NYFx_BoomsNow())
	{
		return;
	}
	NYFx_SkySound(NY_SOUND_BOOM, spot, clients, count);
	if (!shell)
	{
		return;
	}
	int without = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Volley_Watches(client) && !sees[client])
		{
			clients[without++] = client;
		}
	}
	NYFx_SkySound(NY_SOUND_BOOM, spot, clients, without, 0.5);
}

/** The log's numbers of set `set` (NYFx_Set) start over. */
void Skybox_ResetNumbers(int set)
{
	s_iSkyBursts[set] = 0;
	s_iSkySeen[set] = 0;
	s_flSkySum[set] = 0.0;
	s_flSkyNearest[set] = 0.0;
	s_flSkyFarthest[set] = 0.0;
	s_iSkyBalls[set] = 0;
	s_iSkyLooks[set] = 0;
	s_iSkyFound[set] = 0;
	s_bSkyBots[set] = false;
}

/** A burst went off at `spot` of the room. */
static void Skybox_CountBurst(const float spot[3])
{
	int set = NYFx_Set(g_nNYShow);
	bool first = s_iSkyBursts[set]++ == 0;
	for (int axis = 0; axis < 3; axis++)
	{
		if (first || spot[axis] < s_flSkyLow[set][axis])
		{
			s_flSkyLow[set][axis] = spot[axis];
		}
		if (first || spot[axis] > s_flSkyHigh[set][axis])
		{
			s_flSkyHigh[set][axis] = spot[axis];
		}
	}
}

/** And `client` saw it, from this far away in the room: what makes it big or small on their screen. */
static void Skybox_CountSeen(int client, const float spot[3])
{
	int set = NYFx_Set(g_nNYShow);
	float eye[3], from[3];
	GetClientEyePosition(client, eye);
	NY_RoomEye(s_flSkyboxCam, s_flSkyboxScale, eye, from);
	float away = GetVectorDistance(from, spot);
	bool first = s_iSkySeen[set]++ == 0;
	s_flSkySum[set] += away;
	s_flSkyNearest[set] = first || away < s_flSkyNearest[set] ? away : s_flSkyNearest[set];
	s_flSkyFarthest[set] = away > s_flSkyFarthest[set] ? away : s_flSkyFarthest[set];
	s_bSkyBots[set] = s_bSkyBots[set] || IsFakeClient(client);
}

/** A big ball went off over the players, `client` one of them. */
void Skybox_CountBall(int client)
{
	int set = NYFx_Set(g_nNYShow);
	s_iSkyBalls[set]++;
	s_bSkyBots[set] = s_bSkyBots[set] || IsFakeClient(client);
}

/** Where the big bursts since the numbers last started over went off, for a log line. */
void Skybox_Numbers(NyShow show, char[] out, int maxlen)
{
	int set = NYFx_Set(show);
	char sky[256];
	strcopy(sky, sizeof(sky), "no bursts in the 3D skybox");
	if (s_iSkyBursts[set] > 0)
	{
		Format(sky, sizeof(sky), "%d bursts in the 3D skybox, %.0f to %.0f room units from the eyes that saw them (%.0f on average), between %.0f %.0f %.0f and %.0f %.0f %.0f",
			s_iSkyBursts[set], s_flSkyNearest[set], s_flSkyFarthest[set], s_flSkySum[set] / float(s_iSkySeen[set]),
			s_flSkyLow[set][0], s_flSkyLow[set][1], s_flSkyLow[set][2], s_flSkyHigh[set][0], s_flSkyHigh[set][1], s_flSkyHigh[set][2]);
	}
	float big, shrunk;
	NYFx_BigRates(show, big, shrunk);
	Format(out, maxlen, "%s, %d big balls over the players; one player saw %.0f big bursts per 10 s and %.0f small ones in place of a big one; the sky in view in %d of %d looks%s",
		sky, s_iSkyBalls[set], big, shrunk, s_iSkyFound[set], s_iSkyLooks[set], s_bSkyBots[set] ? ", watched by bots" : "");
}
