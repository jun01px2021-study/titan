// titan-seasonal: the flares of the firework shells (titantf/titan#1768), as in
// the first fireworks (#1328): a tf_projectile_flare flies up and the game draws
// its red or blue trail behind it for as long as it exists.
//
//   - It touches nothing and nobody: no collision, no owner, no damage, no
//     gravity. It is removed where its shell bursts, after NY_FLIGHT_MAX ticks
//     at most, and with the show, the map or the plugin.
//   - NY_FLARES in the air at most, and none while the server is short of
//     entities (Titan_CanSpawnEntity): the shell is a streak then.
//   - Its trail counts in every player's budget. A player with no room for it,
//     one out of range and one in Low Performance Mode are not sent the flare.

static int s_iFlareRef[NY_FLARES] = { INVALID_ENT_REFERENCE, ... };
static bool s_bFlareSent[NY_FLARES][MAXPLAYERS + 1];

/** The flare of shell `slot`, or -1. */
static int Flare_Entity(int slot)
{
	return EntRefToEntIndex(s_iFlareRef[slot]);
}

/** This player sees the flare of shell `slot`. */
bool Flare_SentTo(int slot, int client)
{
	return s_bFlareSent[slot][client] && Flare_Entity(slot) != INVALID_ENT_REFERENCE;
}

/** Sends a flare up from `from`, `climb` units in `ticks` ticks, for the players within `range` with room for its trail. */
void Flare_Launch(int slot, const float from[3], float climb, int ticks, float range)
{
	Flare_Remove(slot);
	if (!Titan_CanSpawnEntity())
	{
		return;
	}
	int flare = CreateEntityByName("tf_projectile_flare");
	if (flare <= MaxClients)
	{
		return;
	}
	int clients[MAXPLAYERS + 1];
	int near = NYFx_Near(from, range, clients);
	int sent = 0;
	for (int i = 0; i < near; i++)
	{
		if (NYFx_TakeTrail(clients[i], NY_TrailWeight(ticks), NY_TrailLife(ticks)))
		{
			s_bFlareSent[slot][clients[i]] = true;
			sent++;
		}
	}
	if (sent == 0)
	{
		RemoveEntity(flare);
		return;
	}
	float angles[3] = { -90.0, 0.0, 0.0 };
	float velocity[3];
	velocity[2] = climb * float(NY_TICKS) / float(ticks);
	SetEntProp(flare, Prop_Send, "m_iTeamNum", GetRandomInt(2, 3)); // the colour of its trail
	TeleportEntity(flare, from, angles, NULL_VECTOR);
	DispatchSpawn(flare);
	SetEntProp(flare, Prop_Send, "m_nSolidType", 0); // SOLID_NONE
	SetEntProp(flare, Prop_Send, "m_CollisionGroup", 1); // COLLISION_GROUP_DEBRIS
	SetEntityMoveType(flare, MOVETYPE_NOCLIP);
	TeleportEntity(flare, from, angles, velocity);
	s_iFlareRef[slot] = EntIndexToEntRef(flare);
	if (sent < Flare_Humans())
	{
		SDKHook(flare, SDKHook_SetTransmit, Flare_SetTransmit);
	}
	NYFx_CountFlare(Flare_Count());
}

static int Flare_Humans()
{
	int humans = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		humans += Seasonal_IsHuman(client) ? 1 : 0;
	}
	return humans;
}

static int Flare_Count()
{
	int count = 0;
	for (int slot = 0; slot < NY_FLARES; slot++)
	{
		count += Flare_Entity(slot) != INVALID_ENT_REFERENCE ? 1 : 0;
	}
	return count;
}

/** Only while somebody is not to be sent a flare. */
public Action Flare_SetTransmit(int flare, int client)
{
	for (int slot = 0; slot < NY_FLARES; slot++)
	{
		if (Flare_Entity(slot) == flare)
		{
			return client > 0 && client <= MaxClients && !s_bFlareSent[slot][client] ? Plugin_Handled : Plugin_Continue;
		}
	}
	return Plugin_Continue;
}

/** Shell `slot` bursts: its flare goes, and `pos` becomes where it was. */
void Flare_Land(int slot, float pos[3])
{
	int flare = Flare_Entity(slot);
	if (flare != INVALID_ENT_REFERENCE)
	{
		GetEntPropVector(flare, Prop_Data, "m_vecAbsOrigin", pos);
	}
	Flare_Remove(slot);
}

/** Shell `slot` has no flare any more; its trail fades. */
void Flare_Remove(int slot)
{
	int flare = Flare_Entity(slot);
	if (flare != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(flare);
	}
	s_iFlareRef[slot] = INVALID_ENT_REFERENCE;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_bFlareSent[slot][client] = false;
	}
}
