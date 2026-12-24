// titan-legends: a player who is a boss of their own (#1904). The "Be the X"
// items of titan-consumables turn a player into the Horsemann, Merasmus or a
// legend; TitanLegends_SetNeutralPlayer makes that player neutral with the
// rules of the neutral legend (neutral-fight.sp): both teams hurt them and they
// hurt both, they capture nothing, stand on no team's side of the scoreboard and
// have the boss health bar. The player keeps their real team number all the
// time, so there is no team to give back: only this mark goes.
// Two rules of their own, because a person plays this boss: nobody is hurt by it
// in a spawn room or from inside one, and TF2 itself never damages a building of
// the attacker's team, so such a hit is taken off the building's health here.

static int s_iNeutralPlayer;    // userid, 0 = none
static int s_iNeutralPlayerMax; // the boss bar's 100%

void NeutralPlayer_RegisterNatives()
{
	CreateNative("TitanLegends_SetNeutralPlayer", Native_SetNeutralPlayer);
}

/** The neutral player, 0 = none. */
int NeutralPlayer_Client()
{
	return s_iNeutralPlayer == 0 ? 0 : GetClientOfUserId(s_iNeutralPlayer);
}

bool NeutralPlayer_Is(int client)
{
	return s_iNeutralPlayer != 0 && client >= 1 && client == NeutralPlayer_Client();
}

int NeutralPlayer_MaxHealth()
{
	return s_iNeutralPlayerMax;
}

/** native bool TitanLegends_SetNeutralPlayer(int client, int maxHealth); */
public any Native_SetNeutralPlayer(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	int maxHealth = GetNativeCell(2);
	if (maxHealth <= 0)
	{
		NeutralPlayer_Clear(client);
		return true;
	}
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2
		|| g_bRobotServer || (NeutralPlayer_Client() != 0 && !NeutralPlayer_Is(client)))
	{
		return false;
	}
	s_iNeutralPlayer = GetClientUserId(client);
	s_iNeutralPlayerMax = maxHealth;
	TitanSpots_ReadMap(); // the spawn rooms of NeutralPlayer_Blocks
	Neutral_ForceFriendlyFire();
	BossBar_Update(client);
	LogMessage("Neutral player boss: %N is neutral now (real team %d, health %d)", client, GetClientTeam(client), maxHealth);
	return true;
}

/** This player is no boss any more; nothing happens for anyone else. */
void NeutralPlayer_Clear(int client)
{
	if (!NeutralPlayer_Is(client))
	{
		return;
	}
	BossBar_Hide(client); // while it is still marked
	NeutralPlayer_Shutdown();
	if (!Neutral_IsActive())
	{
		Neutral_RestoreFriendlyFire();
	}
	LogMessage("Neutral player boss: %N is on team %d again", client, GetClientTeam(client));
}

/** Map end and unload: Neutral_Shutdown gives friendly fire back. */
void NeutralPlayer_Shutdown()
{
	s_iNeutralPlayer = 0;
	s_iNeutralPlayerMax = 0;
}

/**
 * A hit `by` a player on a player or building. True = it does no more damage:
 * the neutral player does not fight in spawn rooms, and a building of their own
 * team has lost its health here.
 */
bool NeutralPlayer_Blocks(int victim, int by, int inflictor, float damage)
{
	if (by == victim || !NeutralPlayer_Is(by))
	{
		return false;
	}
	if (NeutralPlayer_InSpawnRoom(by) || (victim <= MaxClients && NeutralPlayer_InSpawnRoom(victim)))
	{
		return true;
	}
	if (victim <= MaxClients || GetEntProp(victim, Prop_Send, "m_iTeamNum") != GetClientTeam(by))
	{
		return false;
	}
	SetVariantInt(RoundToCeil(damage));
	AcceptEntityInput(victim, "RemoveHealth", by, inflictor > 0 && IsValidEntity(inflictor) ? inflictor : by);
	return true;
}

static bool NeutralPlayer_InSpawnRoom(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	return TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0);
}
