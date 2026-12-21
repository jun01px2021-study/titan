// titan-missions: the cart race (#941 item 3). Not a real payload: no
// team_train_watcher, path_track or func_tracktrain is made, so the map's
// own carts, points and round logic are never touched. The cart is the
// stock bomb cart as a plain non-solid prop with a gold outline, moved by
// this plugin along nav mesh paths (TF2's own VScript NavMesh, as the
// escort's walk in sidequest-escort.sp). It starts at a free nav spot fair
// to both teams (titan/spots.inc). Each team has a goal on its own side
// about SQ_CART_IDEAL units away; the cart moves toward the goal of the team
// standing near it alone (1, 1.5 or 1.83 times the speed for 1, 2, 3 or more
// pushers, as a payload), stands while contested or alone, and never rolls
// back. One pusher takes SQ_CART_LEG_SECONDS from the start to either goal,
// whatever the path's length, so both sides are as far in time. The team
// that brings it to its goal wins; when the clock
// (titan_sidequests_cart_seconds, 150 s) runs out the team on whose side
// the cart stands wins; exactly at the start fails (sidequest-race.sp).
// Legs that cross a spawn room are refused.

#define SQ_CART_NAME "titan_sidequest_cart"
#define SQ_CART_POINTS 49          // the start and the escort's SQ_PATH_MAX points
#define SQ_CART_IDEAL 1600.0       // a goal about this far from the start
#define SQ_CART_MIN_LEG 600.0      // a shorter leg is refused
#define SQ_CART_LEG_SECONDS 40.0
#define SQ_CART_REACH 200.0        // a pusher this close on the ground
#define SQ_CART_SNAP 48.0          // further off than this the cart is put back on its path

static int s_iSqCart = INVALID_ENT_REFERENCE;
static int s_iSqCartGlow = INVALID_ENT_REFERENCE;
static float s_flSqCartT;          // -1 BLU's goal, 0 the start, 1 RED's goal
static int s_iSqCartRed;           // pushers now, for the ring and the status
static int s_iSqCartBlu;
static float s_flSqCartPos[3];
static float s_flSqCartLegRed[SQ_CART_POINTS][3];
static float s_flSqCartLegBlu[SQ_CART_POINTS][3];
static int s_iSqCartCountRed;
static int s_iSqCartCountBlu;
static float s_flSqCartLengthRed;
static float s_flSqCartLengthBlu;

void SideQuestCart_OnMapStart()
{
	s_iSqCart = INVALID_ENT_REFERENCE;
	s_iSqCartGlow = INVALID_ENT_REFERENCE;
}

/** Copies the escort's last nav path, behind `start`, into `leg`. False when it crosses a spawn room or is too short. */
static bool SideQuestCart_TakePath(const float start[3], float leg[SQ_CART_POINTS][3], int &count, float &length)
{
	SideQuestPickups_Copy(leg[0], start);
	count = 1;
	for (int i = 0; i < g_iSqPathCount && count < SQ_CART_POINTS; i++)
	{
		if (TitanSpots_InTrigger(g_flSqPath[i], TITAN_SPOTS_ROOMS, 0.0))
		{
			return false;
		}
		SideQuestPickups_Copy(leg[count++], g_flSqPath[i]);
	}
	length = SideQuest_PathLength(leg, count);
	return count >= 2 && length >= SQ_CART_MIN_LEG;
}

/** A leg from `start` to a goal on `team`'s side: the nearest to SQ_CART_IDEAL of up to 3 tried. */
static bool SideQuestCart_Leg(int team, const float start[3], float leg[SQ_CART_POINTS][3], int &count, float &length)
{
	float spots[8][3];
	int found = SideQuestPickups_Spots(spots, 8, team == SQ_TEAM_RED ? TitanSpotSide_Red : TitanSpotSide_Blue, 256.0);
	float dist[8];
	for (int i = 0; i < found; i++)
	{
		dist[i] = GetVectorDistance(spots[i], start);
	}
	for (int tries = 0; tries < 3; tries++)
	{
		int best = SideQuest_ClosestTo(dist, found, SQ_CART_IDEAL);
		if (best == -1 || dist[best] >= 999999.0)
		{
			return false;
		}
		dist[best] = 999999.0; // not tried twice
		if (SideQuestEscort_BuildPath(start, spots[best], team) && SideQuestCart_TakePath(start, leg, count, length))
		{
			return true;
		}
	}
	return false;
}

/** The point `t` stands for, and the yaw of its path there, into `pos` and `yaw`. */
static void SideQuestCart_Point(float t, float pos[3], float &yaw)
{
	int seg;
	float dir[3];
	if (t >= 0.0)
	{
		seg = SideQuest_PathPoint(s_flSqCartLegRed, s_iSqCartCountRed, t * s_flSqCartLengthRed, pos);
		MakeVectorFromPoints(s_flSqCartLegRed[seg], s_flSqCartLegRed[seg + 1], dir);
	}
	else
	{
		seg = SideQuest_PathPoint(s_flSqCartLegBlu, s_iSqCartCountBlu, -t * s_flSqCartLengthBlu, pos);
		MakeVectorFromPoints(s_flSqCartLegBlu[seg], s_flSqCartLegBlu[seg + 1], dir);
	}
	float angles[3];
	GetVectorAngles(dir, angles);
	yaw = angles[1];
}

bool SideQuestCart_Setup(char[] why, int maxlen)
{
	SideQuestCart_Remove();
	float start[3];
	if (!SideQuestZone_Find(start, 0))
	{
		strcopy(why, maxlen, "no free spot on this map");
		return false;
	}
	bool legs = SideQuestCart_Leg(SQ_TEAM_RED, start, s_flSqCartLegRed, s_iSqCartCountRed, s_flSqCartLengthRed)
		&& SideQuestCart_Leg(SQ_TEAM_BLU, start, s_flSqCartLegBlu, s_iSqCartCountBlu, s_flSqCartLengthBlu);
	SideQuestEscort_Reset(); // the escort's path arrays were only borrowed
	if (!legs)
	{
		strcopy(why, maxlen, "no cart path to both teams' sides on this map");
		return false;
	}
	SideQuestZone_Set(start);
	s_flSqCartT = 0.0;
	s_iSqCartRed = 0;
	s_iSqCartBlu = 0;
	float yaw;
	SideQuestCart_Point(0.0, s_flSqCartPos, yaw);
	int glow;
	int ref = SideQuestPickups_Prop(g_sSqCartModel, SQ_CART_NAME, s_flSqCartPos, yaw, glow);
	int cart = EntRefToEntIndex(ref);
	if (cart == INVALID_ENT_REFERENCE)
	{
		strcopy(why, maxlen, "the cart could not be made");
		return false;
	}
	SetEntityMoveType(cart, MOVETYPE_NOCLIP); // moved by its velocity: smooth on clients
	s_iSqCart = ref;
	s_iSqCartGlow = glow;
	SideQuestPickups_StartFast();
	strcopy(g_sSqGoal, SQ_GOAL_LEN, "Push the cart to your side's goal before the other team pushes it to theirs");
	return true;
}

/** Fast tick: count the pushers, move `t`, and steer the cart to its new point. */
void SideQuestCart_Fast()
{
	int cart = EntRefToEntIndex(s_iSqCart);
	if (cart == INVALID_ENT_REFERENCE)
	{
		return;
	}
	float now[3];
	GetEntPropVector(cart, Prop_Data, "m_vecAbsOrigin", now);
	int red = 0;
	int blu = 0;
	float pos[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || g_bSqBot[client] || !IsPlayerAlive(client))
		{
			continue;
		}
		int team = GetClientTeam(client);
		if (team != SQ_TEAM_RED && team != SQ_TEAM_BLU)
		{
			continue;
		}
		GetClientAbsOrigin(client, pos);
		if (!SideQuest_InReach(pos, now, SQ_CART_REACH, SQ_ZONE_HEIGHT))
		{
			continue;
		}
		if (team == SQ_TEAM_RED)
		{
			red++;
		}
		else
		{
			blu++;
		}
		g_bSqContributor[client] = true;
	}
	s_iSqCartRed = red;
	s_iSqCartBlu = blu;
	s_flSqCartT = SideQuest_CartStep(s_flSqCartT, red, blu, SQ_CART_LEG_SECONDS, SQ_PICKUP_FAST);
	float yaw;
	SideQuestCart_Point(s_flSqCartT, s_flSqCartPos, yaw);
	float angles[3];
	angles[1] = yaw;
	float velocity[3];
	if (GetVectorDistance(now, s_flSqCartPos) > SQ_CART_SNAP)
	{
		TeleportEntity(cart, s_flSqCartPos, angles, velocity);
		return;
	}
	// Reach the new point by the next fast tick; standing still is a zero velocity.
	MakeVectorFromPoints(now, s_flSqCartPos, velocity);
	ScaleVector(velocity, 1.0 / SQ_PICKUP_FAST);
	TeleportEntity(cart, NULL_VECTOR, angles, velocity);
}

int SideQuestCart_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (EntRefToEntIndex(s_iSqCart) == INVALID_ENT_REFERENCE)
	{
		strcopy(why, whyLen, "the cart was lost");
		return -1;
	}
	float percent = s_flSqCartT * 100.0;
	g_flSqRaceScore[SQ_TEAM_RED] = percent > 0.0 ? percent : 0.0;
	g_flSqRaceScore[SQ_TEAM_BLU] = percent < 0.0 ? -percent : 0.0;
	int pusher = SideQuest_RaceHolder(s_iSqCartRed, s_iSqCartBlu);
	bool contested = s_iSqCartRed > 0 && s_iSqCartBlu > 0;
	SideQuestPickups_Ring(s_flSqCartPos, SQ_CART_REACH, pusher, contested);
	SideQuestPickups_Ring(s_flSqCartLegRed[s_iSqCartCountRed - 1], SQ_ZONE_RADIUS * 0.6, SQ_TEAM_RED, false);
	SideQuestPickups_Ring(s_flSqCartLegBlu[s_iSqCartCountBlu - 1], SQ_ZONE_RADIUS * 0.6, SQ_TEAM_BLU, false);
	SideQuestRace_Status(s_iSqCartRed, s_iSqCartBlu, "", status, maxlen);
	int winner = SideQuest_CartWinner(s_flSqCartT);
	if (winner != 0)
	{
		return SideQuestRace_Decide(winner, why, whyLen);
	}
	if (!timeUp)
	{
		return 0;
	}
	return SideQuestRace_Decide(SideQuest_RaceWinner(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU]), why, whyLen);
}

/** The cart (followed) and both goals, refreshed every 2 s. */
void SideQuestCart_Markers()
{
	char score[40];
	char text[48];
	SideQuestRace_Score(score, sizeof(score));
	FormatEx(text, sizeof(text), "Cart: %s", score);
	int cart = EntRefToEntIndex(s_iSqCart);
	SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, cart == INVALID_ENT_REFERENCE ? 0 : cart, s_flSqCartPos, text);
	SideQuestHud_Mark(SQ_ANNOTATION_ID + 1, 0, s_flSqCartLegRed[s_iSqCartCountRed - 1], "RED cart goal");
	SideQuestHud_Mark(SQ_ANNOTATION_ID + 2, 0, s_flSqCartLegBlu[s_iSqCartCountBlu - 1], "BLU cart goal");
}

void SideQuestCart_Remove()
{
	SideQuestPickups_Kill(s_iSqCartGlow);
	SideQuestPickups_Kill(s_iSqCart);
}
