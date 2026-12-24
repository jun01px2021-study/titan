// titan-legends: how the guest robots of a normal server (#1589, guest.sp) take sides and move, like a
// neutral legend (neutral-fight.sp). guest.sp calls these every second while a guest is out.

static float s_fGuestStillPos[GUEST_MAX][3];
static int s_iGuestStillTicks[GUEST_MAX];
static int s_iGuestCampTicks[GUEST_MAX];
/** GetEngineTime() of the guests' last side change (they share one side). */
static float s_fGuestSideAt;

/** Request `i` is out now, as `client`; `alone`: no other guest is, so the side starts anew. */
void Guest_StartMoving(int i, int client, bool alone)
{
	if (alone)
	{
		s_fGuestSideAt = GetEngineTime();
	}
	GetClientAbsOrigin(client, s_fGuestStillPos[i]);
	s_iGuestStillTicks[i] = 0;
	s_iGuestCampTicks[i] = 0;
	Hunt_Start(client);
}

/** Every guest takes the side against the player the first one with a target hunts (neutral-hunt.sp). */
void Guest_PickSide(int first, float now)
{
	int seen = 0;
	for (int client = first; client <= MaxClients && seen == 0; client++)
	{
		if (Guest_IsOut(client) && IsClientInGame(client) && IsPlayerAlive(client))
		{
			seen = Neutral_WantedTeam(client);
		}
	}
	int team = GetClientTeam(first);
	int side = Legends_NeutralSide(team, seen, now - s_fGuestSideAt, NEUTRAL_SIDE_MIN_GAP, NEUTRAL_SIDE_MAX);
	if (side < 2)
	{
		return;
	}
	if (side != team)
	{
		s_fGuestSideAt = now;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Guest_IsOut(client) || !IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) == side)
		{
			continue;
		}
		Neutral_SwitchTeam(client, side);
		Guest_SetBuildingTeam(client, "obj_sentrygun", side);
		Guest_SetBuildingTeam(client, "obj_dispenser", side);
		Guest_SetBuildingTeam(client, "obj_teleporter", side);
	}
}

/** What an Engineer guest built changes sides with it. */
static void Guest_SetBuildingTeam(int client, const char[] classname, int team)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, classname)) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hBuilder") != client)
		{
			continue;
		}
		SetVariantInt(team);
		AcceptEntityInput(entity, "SetTeam");
		SetEntProp(entity, Prop_Send, "m_nSkin", team == 3 ? 1 : 0);
	}
}

/** A guest that stands still or camps a spawn moves to another place, like a neutral legend. */
void Guest_KeepMoving(int i, int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fGuestStillPos[i]) > NEUTRAL_STILL_UNITS)
	{
		s_fGuestStillPos[i] = pos;
		s_iGuestStillTicks[i] = 0;
	}
	else
	{
		s_iGuestStillTicks[i]++;
	}
	s_iGuestCampTicks[i] = Neutral_NearSpawn(pos) ? s_iGuestCampTicks[i] + 1 : 0;
	if (s_iGuestStillTicks[i] < NEUTRAL_STILL_TICKS && s_iGuestCampTicks[i] < NEUTRAL_CAMP_TICKS)
	{
		return;
	}
	s_iGuestStillTicks[i] = 0;
	s_iGuestCampTicks[i] = 0;
	float spot[3];
	if (Neutral_FindSpot(client, spot))
	{
		TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
		s_fGuestStillPos[i] = spot;
	}
}
