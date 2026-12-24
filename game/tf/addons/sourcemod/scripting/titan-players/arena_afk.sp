// titan-players: AFK players sit out arena modes (#1210). On Slender Fortress,
// VS Saxton Hale / Freak Fortress, Deathrun, Dodgeball and Prop Hunt a player
// marked AFK (idle system or !afk) moves to spectator. The mode plugins only
// spawn, queue and count players on RED/BLU (SF2 IsClientParticipating and its
// queue, the FF2/VSH boss queue, the Deathrun activator pick, Dodgeball and
// arena last-player checks), so an AFK player no longer spawns, can't be
// picked as boss or activator and doesn't count as a team's last player.
// Moving, `!afk` again or picking a team brings them back with
// "jointeam auto" (the mode's own team rules apply); they play from the next
// round. Every skip and return is a "titan-players: arena AFK" log line.
// Where a bot can play the mode for the player (titan-autoplay, #1417) they
// stay on their team instead.

static bool g_bArenaBenched[MAXPLAYERS + 1];
static bool g_bArenaAnnounced;

void ArenaAfk_Init()
{
	AddCommandListener(ArenaAfk_OnJoinTeam, "jointeam");
	AddCommandListener(ArenaAfk_OnJoinTeam, "autoteam");
	HookEvent("teamplay_round_start", ArenaAfk_OnRoundStart, EventHookMode_PostNoCopy);
}

void ArenaAfk_OnMapStart()
{
	g_bArenaAnnounced = false;
}

void ArenaAfk_OnClientReset(int client)
{
	g_bArenaBenched[client] = false;
}

/** Arena-style modes: no late spawns, one boss or activator, last-player rules. */
static bool ArenaAfk_IsArena()
{
	return !Players_IsNormalMode() || Players_ServerTypeContains("Dodgeball");
}

static void ArenaAfk_Mode(char[] mode, int maxlen)
{
	ConVar cv = FindConVar("sm_servertype");
	if (cv == null)
	{
		strcopy(mode, maxlen, "?");
		return;
	}
	cv.GetString(mode, maxlen);
}

/** Called by Idle_SetAway once the player is AFK. */
void ArenaAfk_OnAway(int client)
{
	if (!ArenaAfk_IsArena() || GetClientTeam(client) <= view_as<int>(TFTeam_Spectator))
	{
		return;
	}
	if (TitanAutoplay_Will(client))
	{
		LogMessage("titan-players: arena AFK stays %L: autoplay plays for them (#1417)", client);
		return;
	}
	ArenaAfk_Bench(client, "went AFK");
}

/** Called by Idle_SetBack once the player is back. */
void ArenaAfk_OnBack(int client)
{
	if (!g_bArenaBenched[client])
	{
		return;
	}
	g_bArenaBenched[client] = false;
	if (GetClientTeam(client) != view_as<int>(TFTeam_Spectator))
	{
		return;
	}
	char mode[64];
	ArenaAfk_Mode(mode, sizeof(mode));
	LogMessage("titan-players: arena AFK back %L, rejoins a team (mode=%s, #1210)", client, mode);
	FakeClientCommandEx(client, "jointeam auto");
}

static void ArenaAfk_Bench(int client, const char[] why)
{
	int team = GetClientTeam(client);
	bool alive = IsPlayerAlive(client);
	g_bArenaBenched[client] = true;
	ChangeClientTeam(client, view_as<int>(TFTeam_Spectator));
	char mode[64];
	ArenaAfk_Mode(mode, sizeof(mode));
	LogMessage("titan-players: arena AFK skip %L %s: team %d -> spectator, alive=%d; no spawn, boss or activator pick, round count (mode=%s, #1210)",
		client, why, team, alive, mode);
	Titan_PrintToChat(client, "You are AFK, so you sit out the rounds in spectator. Move or type !afk to play again.");
}

/** A player who picks a team by hand is back (the mode's team rules still apply). */
public Action ArenaAfk_OnJoinTeam(int client, const char[] command, int argc)
{
	if (Players_IsHuman(client) && g_bArenaBenched[client])
	{
		g_bArenaBenched[client] = false;
		Idle_Return(client);
	}
	return Plugin_Continue;
}

/** Fallback before the mode picks its boss and players: bench anyone AFK still on a team. */
public void ArenaAfk_OnRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	if (!ArenaAfk_IsArena())
	{
		return;
	}
	if (!g_bArenaAnnounced)
	{
		g_bArenaAnnounced = true;
		char mode[64];
		ArenaAfk_Mode(mode, sizeof(mode));
		LogMessage("titan-players: arena AFK skip on (mode=%s): AFK players sit out in spectator (#1210)", mode);
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Players_IsHuman(i) && Idle_IsIdle(i) && GetClientTeam(i) > view_as<int>(TFTeam_Spectator)
			&& !TitanAutoplay_Will(i))
		{
			ArenaAfk_Bench(i, "is AFK at round start");
		}
	}
}
