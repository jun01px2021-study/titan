// titan-server: team list guard (#1124, same crash as #1079).
//
// Every team keeps a list of its players, and the game sends that list to all
// clients (SendProxy_PlayerList). A player is taken off a list using the team
// number the player has at that moment (m_iTeamNum). Code that writes
// m_iTeamNum directly, without a real team change, leaves the player on the
// old team's list. When that player then changes team or leaves, the old list
// keeps a dead entry, and the next update sent to clients crashes the server
// (SEGV in SendProxy_PlayerList, every player drops with "Lost connection").
//
// Known writers: the Gun Game maps' own script (gg_deadlock and the other
// FFA/Gun Game maps, ffa/gamemode/assist_manager.nut) flips a killed player's
// m_iTeamNum to BLU for one frame on every kill, and the old neutral legend
// bot (#1079, fixed in titan-legends 8cf63202).
//
// The guard remembers the team each player really joined (from player_team,
// which the game fires on every real team change). Right before a team change
// takes the player off a list (player_team, pre hook), and when the player
// leaves (OnClientDisconnect, before the game drops the player from the list),
// a mismatched m_iTeamNum is put back, so the right list loses the player.
// `titan_fix_team_lists 0` turns it off.
//
// Not every team change fires player_team: Freak Fortress 2 moves its bosses to
// the boss team with CTeam::RemovePlayer/AddPlayer plus an m_iTeamNum write
// (SDKCall_ChangeClientTeam), so the lists follow the number. Putting that
// number back made the next real team change take the boss off the wrong list,
// leaving them on BLU's list for good; TF2's arena check then saw a living
// "BLU" player and the round never ended when all of BLU died (#1286). So the
// number is only put back when the team it names lists fewer players than
// claim it (GetTeamClientCount is the list's real length), i.e. the player is
// not on that list; otherwise the remembered list is stale and is dropped.

#define TEAMGUARD_LOG_PER_MAP 30

ConVar g_cvTeamGuard;
int g_TeamGuardList[MAXPLAYERS + 1] = { -1, ... };   // team list the player is on; -1 = not known yet
int g_TeamGuardRestored;                            // this map
int g_TeamGuardLogged;                              // this map

void TeamGuard_Init()
{
	g_cvTeamGuard = CreateConVar("titan_fix_team_lists", "1", "1 = before a team change or a leave, put back a team number that a script or plugin wrote without a real team change, so no team keeps a dead player entry (crash fix #1124).", _, true, 0.0, true, 1.0);
	HookEvent("player_team", TeamGuard_OnPlayerTeamPre, EventHookMode_Pre);
	// Late load: the current team is the best guess for players already in game.
	for (int client = 1; client <= MaxClients; client++)
	{
		g_TeamGuardList[client] = IsClientInGame(client) ? GetClientTeam(client) : -1;
	}
}

void TeamGuard_OnMapStart()
{
	g_TeamGuardRestored = 0;
	g_TeamGuardLogged = 0;
}

void TeamGuard_OnClientConnected(int client)
{
	g_TeamGuardList[client] = -1;
}

void TeamGuard_OnClientDisconnect(int client)
{
	if (IsClientInGame(client))
	{
		TeamGuard_Restore(client, "leave");
	}
	g_TeamGuardList[client] = -1;
}

// Fired by the game inside the team change, before the player leaves the old
// list and joins the new one. Pre hook, so it still runs when another plugin
// hides the team change message.
public Action TeamGuard_OnPlayerTeamPre(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && IsClientInGame(client))
	{
		TeamGuard_Restore(client, "team change");
		g_TeamGuardList[client] = event.GetBool("disconnect") ? -1 : event.GetInt("team");
	}
	return Plugin_Continue;
}

void TeamGuard_Restore(int client, const char[] when)
{
	if (!g_cvTeamGuard.BoolValue)
	{
		return;
	}
	int number = GetEntProp(client, Prop_Send, "m_iTeamNum");
	int list = g_TeamGuardList[client];
	if (!TeamGuard_NeedsRestore(number, list))
	{
		return;
	}
	if (number >= 0 && number < GetTeamCount()
		&& TeamGuard_OnNumberList(TeamGuard_Claims(number), GetTeamClientCount(number)))
	{
		// Moved between the lists by a plugin (FF2 boss swap): already on the right list.
		if (g_TeamGuardLogged < TEAMGUARD_LOG_PER_MAP)
		{
			g_TeamGuardLogged++;
			LogMessage("Team list guard: %N has team number %d and is on that team's list at %s (moved by a plugin, not on team %d's list); left as is (#1286)",
				client, number, when, list);
		}
		return;
	}
	SetEntProp(client, Prop_Send, "m_iTeamNum", list);
	g_TeamGuardRestored++;
	if (g_TeamGuardLogged < TEAMGUARD_LOG_PER_MAP)
	{
		g_TeamGuardLogged++;
		LogMessage("Team list guard: %N had team number %d but is on team %d's list at %s; put back %d (%d this map)",
			client, number, list, when, list, g_TeamGuardRestored);
	}
}

/** Players in game whose team number is `team` (bots and SourceTV too: they are on the lists). */
static int TeamGuard_Claims(int team)
{
	int claims = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && GetEntProp(i, Prop_Send, "m_iTeamNum") == team)
		{
			claims++;
		}
	}
	return claims;
}
