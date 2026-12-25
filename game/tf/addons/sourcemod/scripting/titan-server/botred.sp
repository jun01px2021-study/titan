// titan-server: bots fight on RED with the players (titantf/titan#173).
//
// On maps where every player must join RED (boss and raid maps set
// mp_humans_must_join_team "red"), quota bots still fill BLU and fight the
// players. A bot that spawns on BLU there is moved to RED the next frame
// without a death and put next to a random living RED teammate, a player before
// a bot, so it joins the fight instead of standing in the BLU spawn.
//
// ChangeClientTeam is a real team change, so the team lists stay right
// (teamguard.sp, #1124). The life state reads "dead" only for that moment, so
// TF2 does not kill the bot for switching (the same way titan-legends'
// neutral-fight.sp moves a legend).
//
// `titan_bots_red`: 0 off, 1 (default) only while mp_humans_must_join_team is
// "red", 2 on every map. Never in MvM, where the BLU robots are the enemy, and
// never a neutral legend, a guest robot or a player boss of titan-legends.

ConVar g_cvBotRed;
ConVar g_cvBotRedHumansTeam;
int g_BotRedMoved;              // bots moved on this map

void BotRed_Init()
{
	g_cvBotRed = CreateConVar("titan_bots_red", "1", "Bots that spawn on BLU move to RED without a death, next to a random RED teammate (#173): 0 = off, 1 = only while mp_humans_must_join_team is red, 2 = on every map. Never in MvM.", _, true, 0.0, true, 2.0);
	g_cvBotRedHumansTeam = FindConVar("mp_humans_must_join_team");
	HookEvent("player_spawn", BotRed_OnSpawn);
	LogMessage("Bots to RED on: a bot that spawns on BLU moves to RED where every player must join RED (#173)");
}

void BotRed_OnMapEnd()
{
	if (g_BotRedMoved > 0)
	{
		LogMessage("Bots to RED: %d moves on this map (#173)", g_BotRedMoved);
	}
	g_BotRedMoved = 0;
}

static bool BotRed_Active()
{
	int mode = g_cvBotRed.IntValue;
	if (mode == 0 || Titan_IsMvM())
	{
		return false;
	}
	if (mode == 2)
	{
		return true;
	}
	if (g_cvBotRedHumansTeam == null)
	{
		return false;
	}
	char team[16];
	g_cvBotRedHumansTeam.GetString(team, sizeof(team));
	return StrEqual(team, "red", false);
}

/** A bot of the game on BLU, not SourceTV or a replay, and nobody's boss. */
static bool BotRed_IsBluBot(int client)
{
	return client > 0 && IsClientInGame(client) && IsFakeClient(client)
		&& !IsClientSourceTV(client) && !IsClientReplay(client)
		&& IsPlayerAlive(client) && TF2_GetClientTeam(client) == TFTeam_Blue
		&& (GetFeatureStatus(FeatureType_Native, "TitanLegends_IsNeutral") != FeatureStatus_Available
			|| !TitanLegends_IsNeutral(client));
}

public void BotRed_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	if (BotRed_IsBluBot(GetClientOfUserId(userid)) && BotRed_Active())
	{
		// Next frame: the spawn (loadout, spawn point, other plugins' work) is done.
		RequestFrame(BotRed_Move, userid);
	}
}

public void BotRed_Move(int userid)
{
	int client = GetClientOfUserId(userid);
	if (!BotRed_IsBluBot(client) || !BotRed_Active())
	{
		return;
	}
	int life = GetEntProp(client, Prop_Send, "m_lifeState");
	SetEntProp(client, Prop_Send, "m_lifeState", 2);
	ChangeClientTeam(client, view_as<int>(TFTeam_Red));
	SetEntProp(client, Prop_Send, "m_lifeState", life);
	if (TF2_GetClientTeam(client) != TFTeam_Red)
	{
		return;
	}
	g_BotRedMoved++;
	int mate = BotRed_PickTeammate(client);
	if (mate == 0)
	{
		return;
	}
	float origin[3];
	float angles[3];
	float still[3];
	GetClientAbsOrigin(mate, origin);
	GetClientEyeAngles(mate, angles);
	angles[0] = 0.0;
	angles[2] = 0.0;
	TeleportEntity(client, origin, angles, still);
}

/**
 * A random living RED teammate of `client`: a player when there is one, else a
 * bot. Nobody who ducks: a standing bot could get stuck in a low room. 0 = none.
 */
static int BotRed_PickTeammate(int client)
{
	int humans[MAXPLAYERS + 1];
	int bots[MAXPLAYERS + 1];
	int humanCount = 0;
	int botCount = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || !IsPlayerAlive(i) || TF2_GetClientTeam(i) != TFTeam_Red
			|| (GetEntityFlags(i) & FL_DUCKING) != 0)
		{
			continue;
		}
		if (IsFakeClient(i))
		{
			bots[botCount++] = i;
		}
		else
		{
			humans[humanCount++] = i;
		}
	}
	if (humanCount > 0)
	{
		return humans[GetRandomInt(0, humanCount - 1)];
	}
	return botCount > 0 ? bots[GetRandomInt(0, botCount - 1)] : 0;
}
