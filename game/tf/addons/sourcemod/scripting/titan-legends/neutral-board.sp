// titan-legends: a neutral bot is on no team's side of the scoreboard (#1745):
// the neutral legends and the guest robots (#1589) of a normal server.
//
// TF2 has no third playing team, and writing m_iTeamNum crashed game clients
// (#1079), so the bot stays a real RED or BLU player and fights as before.
// Only what the game tells its clients and counts is changed:
// - The scoreboard, the kill feed and the chat colour read the team of
//   tf_player_manager (m_iTeam). It is written again after every update of
//   that entity: 0 for these bots, the value of a player who has not picked a
//   team yet. TF2 lists such a player by name under "Spectators".
// - The player number of a team, autobalance, the join and class limits read
//   the team's own player list. The bot is on that list only while the game
//   thinks, as sentries look for their targets there. CTFGameRules::Think,
//   which balances the teams, runs twice a frame: before everything else
//   thinks (GameStartFrame) and after it (FrameUpdatePostEntityThink). The bot
//   is off during both, back on after the first and off after the second.
//   A bot that has not spawned yet stays on during both, as the respawn waves
//   read the list too: OnGameFrame puts it on.
//   CTeam's own functions do it: those of CTFTeam send every client an event.
// Taking it off always means both lists, and putting it on means its real
// team's only, so no list can keep a bot twice or one that left (#1079).
//
// The name above the crosshair (target ID) and the robot's own colours still
// come from its real team: the game client reads m_iTeamNum for them.
// The server log has one line for each bot that comes out:
//   Neutral on the scoreboard: NAME: real team RED, scoreboard team 0 (none), players without it RED 5 BLU 6, team lists RED 5 BLU 6

#define NEUTRAL_BOARD_TEAM        0
#define NEUTRAL_BOARD_LOG_SECONDS 2.0

static Handle s_hBoardAdd;
static Handle s_hBoardRemove;
/** The lists of the teams can be changed (gamedata). */
static bool s_bBoardLists;
/** The bot is off the lists now. */
static bool s_bBoardOff[MAXPLAYERS + 1];
/** The bot has its log line, or it is on its way. */
static bool s_bBoardTold[MAXPLAYERS + 1];
/** How often the game's rules have run in this frame. */
static int s_iBoardThinks;

void NeutralBoard_Init()
{
	GameData conf = new GameData("tf2.titan");
	DynamicDetour think;
	if (conf != null)
	{
		s_hBoardAdd = NeutralBoard_Prepare(conf, "CTeam::AddPlayer");
		s_hBoardRemove = NeutralBoard_Prepare(conf, "CTeam::RemovePlayer");
		think = DynamicDetour.FromConf(conf, "CTFGameRules::Think");
		delete conf;
	}
	s_bBoardLists = s_hBoardAdd != null && s_hBoardRemove != null && think != null
		&& think.Enable(Hook_Pre, NeutralBoard_OnThink) && think.Enable(Hook_Post, NeutralBoard_OnThinkPost);
	if (!s_bBoardLists)
	{
		LogError("titan-legends: no CTeam::AddPlayer, CTeam::RemovePlayer or CTFGameRules::Think (gamedata tf2.titan.txt): neutral robots still count in their team's player number (#1745)");
	}
	LogMessage("titan-legends: neutral Legends and special robots are under no team on the scoreboard, %s (#1745)",
		s_bBoardLists ? "and in no team's player number" : "but in a team's player number");
}

static Handle NeutralBoard_Prepare(GameData conf, const char[] key)
{
	StartPrepSDKCall(SDKCall_Entity);
	if (!PrepSDKCall_SetFromConf(conf, SDKConf_Signature, key))
	{
		return null;
	}
	PrepSDKCall_AddParameter(SDKType_CBasePlayer, SDKPass_Pointer);
	return EndPrepSDKCall();
}

/** Map start, and a late load: the player manager lives as long as the map. */
void NeutralBoard_OnMapStart()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_bBoardOff[client] = false;
		s_bBoardTold[client] = false;
	}
	int resource = GetPlayerResourceEntity();
	if (resource == -1)
	{
		LogError("titan-legends: no player manager on this map: neutral robots show under their real team (#1745)");
		return;
	}
	SDKHook(resource, SDKHook_ThinkPost, NeutralBoard_OnResource);
}

/** The game just wrote every player's team for the clients: none for the neutral bots. */
public void NeutralBoard_OnResource(int resource)
{
	if (g_bRobotServer)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (NeutralPlayer_Is(client))
		{
			SetEntProp(resource, Prop_Send, "m_iTeam", NEUTRAL_BOARD_TEAM, _, client); // shown only: it stays on its team's list
			continue;
		}
		if (!NeutralLog_IsLegendBot(client))
		{
			continue;
		}
		SetEntProp(resource, Prop_Send, "m_iTeam", NEUTRAL_BOARD_TEAM, _, client);
		if (!s_bBoardTold[client] && Neutral_IsNeutral(client))
		{
			s_bBoardTold[client] = true;
			CreateTimer(NEUTRAL_BOARD_LOG_SECONDS, Timer_NeutralBoardLog, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
		}
	}
}

/* --------------------------- the teams' player lists --------------------------- */

/** A frame starts: every bot is on its team's list, also one that waits for its respawn wave. */
public void OnGameFrame()
{
	s_iBoardThinks = 0;
	NeutralBoard_PutBack();
}

void NeutralBoard_PutBack()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!s_bBoardOff[client])
		{
			continue;
		}
		s_bBoardOff[client] = false;
		if (!IsClientInGame(client))
		{
			continue;
		}
		NeutralBoard_TakeOff(client);
		int team = GetClientTeam(client);
		if (team == 2 || team == 3)
		{
			SDKCall(s_hBoardAdd, GetTeamEntity(team), client);
		}
	}
}

/** Off both lists, so it does not matter which one it was on; no harm when it was on none. */
static void NeutralBoard_TakeOff(int client)
{
	SDKCall(s_hBoardRemove, GetTeamEntity(2), client);
	SDKCall(s_hBoardRemove, GetTeamEntity(3), client);
}

/** The game balances the teams now, before and after the fight of this frame. */
public MRESReturn NeutralBoard_OnThink(Address rules)
{
	NeutralBoard_Hide(false);
	return MRES_Ignored;
}

public MRESReturn NeutralBoard_OnThinkPost(Address rules)
{
	if (++s_iBoardThinks == 1)
	{
		NeutralBoard_PutBack(); // the fight comes now: the sentries have to find them
	}
	else
	{
		NeutralBoard_Hide(true);
	}
	return MRES_Ignored;
}

/** Takes the neutral bots off the lists; `coming`: those that have not spawned as one yet too. */
static void NeutralBoard_Hide(bool coming)
{
	if (g_bRobotServer || !s_bBoardLists)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!s_bBoardOff[client] && NeutralLog_IsLegendBot(client) && (coming || s_bBoardTold[client]))
		{
			s_bBoardOff[client] = true;
			NeutralBoard_TakeOff(client);
		}
	}
}

/** Before the bot is forgotten: a bot that leaves is on no list, whatever its team number says. */
void NeutralBoard_OnDisconnect(int client)
{
	if (s_bBoardLists && !g_bRobotServer && IsClientInGame(client) && (s_bBoardOff[client] || NeutralLog_IsLegendBot(client)))
	{
		NeutralBoard_TakeOff(client);
	}
	s_bBoardOff[client] = false;
	s_bBoardTold[client] = false;
}

/* ------------------------------------ log ------------------------------------ */

public Action Timer_NeutralBoardLog(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	int resource = GetPlayerResourceEntity();
	if (client == 0 || !IsClientInGame(client) || resource == -1)
	{
		return Plugin_Stop;
	}
	int players[4];
	for (int other = 1; other <= MaxClients; other++)
	{
		if (IsClientInGame(other) && !NeutralLog_IsLegendBot(other))
		{
			players[GetClientTeam(other)]++;
		}
	}
	int shown = GetEntProp(resource, Prop_Send, "m_iTeam", _, client);
	int red = GetTeamClientCount(2), blu = GetTeamClientCount(3);
	LogMessage("Neutral on the scoreboard: %N: real team %s, scoreboard team %d%s, players without it RED %d BLU %d, team lists RED %d BLU %d%s",
		client, GetClientTeam(client) == 2 ? "RED" : "BLU", shown, shown == NEUTRAL_BOARD_TEAM ? " (none)" : "",
		players[2], players[3], red, blu, players[2] == red && players[3] == blu ? "" : " (NOT the same)");
	return Plugin_Stop;
}
