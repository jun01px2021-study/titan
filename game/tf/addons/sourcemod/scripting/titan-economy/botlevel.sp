// Bot levels (#55): on PvP maps a bot has a level just for show. It is kept in
// this plugin only and never sent to titan-api: no counters, no profile, no
// leaderboard. A bot joins at a random level of the legacy curve (1 to 20) and
// earns the player base XP times BOTLEVEL_SCALE for its kills, assists,
// buildings destroyed and captures; the level is the legacy curve of that XP
// (include/titan/level.inc). A level-up shows what everyone sees of a player's
// level-up (LevelUp_ShowBot: the "has reached" line, a tier line, the class
// voice line) and writes one game log line:
//   titan-economy: bot level up name="<bot>" level=<n> xp=<xp>
// Not on MvM, tower defense, bowling, dodgeball, zombie or idle / sandbox
// servers, and never for a neutral legend's bot (titan-legends, #1178). Event
// driven only: nothing runs per frame. Gone when the bot leaves (map change).

/** Bot XP per award = player base XP x this, so a bot levels a few times a map. */
#define BOTLEVEL_SCALE 5
#define BOTLEVEL_KILL 30
#define BOTLEVEL_ASSIST 15
#define BOTLEVEL_BUILDING 15
#define BOTLEVEL_CAPTURE 100
/** teamplay_flag_event `eventtype` of a capture; object_destroyed `objecttype` of a sapper. */
#define BOTLEVEL_FLAG_CAPTURED 2
#define BOTLEVEL_OBJECT_SAPPER 3

/** Cosmetic XP of a bot, 0 = none yet (not a levelled bot). */
static int s_iBotXp[MAXPLAYERS + 1];
/** Level last shown for the bot (legacy curve of its XP). */
static int s_iBotLevel[MAXPLAYERS + 1];

void BotLevel_Init()
{
	HookEvent("player_death", Event_BotLevelDeath);
	HookEvent("object_destroyed", Event_BotLevelObject);
	HookEvent("teamplay_point_captured", Event_BotLevelPoint);
	HookEvent("teamplay_flag_event", Event_BotLevelFlag);
}

void BotLevel_Reset(int client)
{
	s_iBotXp[client] = 0;
	s_iBotLevel[client] = 0;
}

/** Bots level on this map: a PvP mode. */
static bool BotLevel_MapAllows()
{
	return !Gamemode_IsMvM() && !Gamemode_IsBowling() && !Gamemode_IsZombie() && !Gamemode_IsFarm()
		&& !Gamemode_MapContains("td_") && !Gamemode_MapContains("tfdb_") && !Gamemode_ServerTypeContains("Dodgeball");
}

/** `client` is a bot that levels: not SourceTV / replay, not a neutral legend. */
static bool BotLevel_IsBot(int client)
{
	if (!Titan_IsValidClient(client) || !IsFakeClient(client))
	{
		return false;
	}
	return GetFeatureStatus(FeatureType_Native, "TitanLegends_IsNeutral") != FeatureStatus_Available
		|| !TitanLegends_IsNeutral(client);
}

/** Adds `baseXp` (player base XP) to a bot's level; shows and logs a level-up. */
static void BotLevel_Add(int bot, int baseXp)
{
	if (!BotLevel_IsBot(bot))
	{
		return;
	}
	if (s_iBotXp[bot] <= 0)
	{
		s_iBotXp[bot] = GetRandomInt(1000, 20999);
		s_iBotLevel[bot] = TitanLevel_FromXp(s_iBotXp[bot]);
	}
	s_iBotXp[bot] += baseXp * BOTLEVEL_SCALE;
	int level = TitanLevel_FromXp(s_iBotXp[bot]);
	if (level <= s_iBotLevel[bot])
	{
		return;
	}
	s_iBotLevel[bot] = level;
	LevelUp_ShowBot(bot, level);
	LogToGame("titan-economy: bot level up name=\"%N\" level=%d xp=%d", bot, level, s_iBotXp[bot]);
}

public void Event_BotLevelDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	int assister = GetClientOfUserId(event.GetInt("assister"));
	if (!Titan_IsValidClient(victim) || !Titan_IsValidClient(attacker) || victim == attacker
		|| (!IsFakeClient(attacker) && !(assister > 0 && IsFakeClient(assister))) || !BotLevel_MapAllows())
	{
		return;
	}
	if (g_bInSpawn[victim] || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)
		|| (GetClientTeam(victim) == GetClientTeam(attacker) && !Progression_NeutralFight(victim, attacker)))
	{
		return;
	}
	BotLevel_Add(attacker, BOTLEVEL_KILL);
	if (assister > 0 && assister != victim)
	{
		BotLevel_Add(assister, BOTLEVEL_ASSIST);
	}
}

public void Event_BotLevelObject(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	int index = event.GetInt("index");
	if (attacker <= 0 || !IsClientInGame(attacker) || !IsFakeClient(attacker)
		|| event.GetInt("objecttype") == BOTLEVEL_OBJECT_SAPPER || index <= MaxClients || !IsValidEntity(index)
		|| GetEntProp(index, Prop_Send, "m_iTeamNum") == GetClientTeam(attacker) || !BotLevel_MapAllows())
	{
		return;
	}
	BotLevel_Add(attacker, BOTLEVEL_BUILDING);
}

/** `cappers` holds one client index per byte. */
public void Event_BotLevelPoint(Event event, const char[] name, bool dontBroadcast)
{
	char cappers[MAXPLAYERS + 1];
	event.GetString("cappers", cappers, sizeof(cappers));
	if (cappers[0] == '\0' || !BotLevel_MapAllows())
	{
		return;
	}
	for (int i = 0; cappers[i] != '\0'; i++)
	{
		BotLevel_Add(cappers[i], BOTLEVEL_CAPTURE);
	}
}

/** `player` is the client index of the carrier. */
public void Event_BotLevelFlag(Event event, const char[] name, bool dontBroadcast)
{
	if (event.GetInt("eventtype") == BOTLEVEL_FLAG_CAPTURED && BotLevel_MapAllows())
	{
		BotLevel_Add(event.GetInt("player"), BOTLEVEL_CAPTURE);
	}
}
