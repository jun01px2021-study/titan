// titan-server: "Challenge now" (titantf/titan#1894). A player presses the
// button on a mission or contract, the website picks an empty server and sends
//
//   sm_challenge_load <id> <unix time> <map> <mission or ->
//
// over the RCON relay. Nothing changes unless the server is empty at that very
// moment and the command is not too late. The answer is one line,
// "[challenge] <id> <word>", which the website reads:
//
//   changing   the map changes now
//   busy       somebody is on the server or joining it
//   fetching   the map is not here yet and is being downloaded: ask again
//   expired    the command came too late
//   refused    not a map or mission name
//
// What was asked for waits in `titan_challenge`, which outlives the map change:
// titan-mvm loads that mission instead of a random one (titan-mvm/challenge.sp).
// The website connects the player once this server says that map and mission are
// loaded. It counts for that one map only; after it the rotation goes on.

/** Map and mission are loaded within this, or they are not asked for any more. */
#define CHALLENGE_LOAD_SECONDS 180
#define CHALLENGE_CHECK_SECONDS 3.0
/** Id, time, map and mission. */
#define CHALLENGE_PARTS 4

/** "<id> <until> <map> <mission or ->" of the last request; "" = none. */
static ConVar s_cvChallenge;
/** On the real clock: the game clock stands still while nobody is on. */
static int s_iChallengeMapStart;

void Challenge_Init()
{
	s_cvChallenge = CreateConVar("titan_challenge", "", "The map and mission a player asked for with Challenge now on the website. Set by the plugin.", FCVAR_DONTRECORD);
	RegServerCmd("sm_challenge_load", Command_ChallengeLoad, "Sent by the website: change an empty server to a map and mission.");
}

public Action Command_ChallengeLoad(int args)
{
	char id[32], until[16], map[PLATFORM_MAX_PATH], mission[PLATFORM_MAX_PATH];
	GetCmdArg(1, id, sizeof(id));
	GetCmdArg(2, until, sizeof(until));
	GetCmdArg(3, map, sizeof(map));
	GetCmdArg(4, mission, sizeof(mission));
	bool anyMission = StrEqual(mission, "-");
	if (args != CHALLENGE_PARTS || !MapPool_ValidName(id, false) || !MapPool_ValidName(map, false)
		|| !(anyMission || MapPool_ValidName(mission, false)))
	{
		return Challenge_Answer(id, "refused", map, mission);
	}
	if (GetTime() > StringToInt(until))
	{
		return Challenge_Answer(id, "expired", map, mission);
	}
	if (Server_CountConnectedHumans() != 0)
	{
		return Challenge_Answer(id, "busy", map, mission);
	}
	if (!IsMapValid(map))
	{
		// titan-mapfetch downloads it; the website asks again.
		ServerCommand("sm_fetchmap \"%s\"", map);
		return Challenge_Answer(id, "fetching", map, mission);
	}
	char wanted[256];
	FormatEx(wanted, sizeof(wanted), "%s %d %s %s", id, GetTime() + CHALLENGE_LOAD_SECONDS, map, mission);
	s_cvChallenge.SetString(wanted);
	Challenge_Answer(id, "changing", map, mission);
	ForceChangeLevel(map, "Challenge now");
	return Plugin_Handled;
}

/** One line for the website, and one with everything in the server log. */
static Action Challenge_Answer(const char[] id, const char[] word, const char[] map, const char[] mission)
{
	PrintToServer("[challenge] %s %s", id, word);
	LogMessage("Challenge %s: %s (map %s, mission %s, %d players)", id, word, map, mission, Server_CountConnectedHumans());
	return Plugin_Handled;
}

/** The request this server works on; false when there is none, or no longer. */
static bool Challenge_Read(char[] id, int idLen, char[] map, int mapLen, char[] mission, int missionLen)
{
	char wanted[256], parts[CHALLENGE_PARTS][PLATFORM_MAX_PATH];
	s_cvChallenge.GetString(wanted, sizeof(wanted));
	if (ExplodeString(wanted, " ", parts, sizeof(parts), sizeof(parts[])) != CHALLENGE_PARTS || GetTime() > StringToInt(parts[1]))
	{
		return false;
	}
	strcopy(id, idLen, parts[0]);
	strcopy(map, mapLen, parts[2]);
	strcopy(mission, missionLen, parts[3]);
	return true;
}

void Challenge_OnMapStart()
{
	s_iChallengeMapStart = GetTime();
	char id[32], map[PLATFORM_MAX_PATH], mission[PLATFORM_MAX_PATH], now[PLATFORM_MAX_PATH];
	if (!Challenge_Read(id, sizeof(id), map, sizeof(map), mission, sizeof(mission)))
	{
		return;
	}
	GetCurrentMap(now, sizeof(now));
	if (!StrEqual(now, map, false))
	{
		LogMessage("Challenge %s: %s started instead of %s.", id, now, map);
		s_cvChallenge.SetString("");
		return;
	}
	LogMessage("Challenge %s: %s started.", id, map);
	// The mission comes a few seconds after the map (rafmod loads it late).
	CreateTimer(CHALLENGE_CHECK_SECONDS, Timer_ChallengeLoaded, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_ChallengeLoaded(Handle timer)
{
	char id[32], map[PLATFORM_MAX_PATH], mission[PLATFORM_MAX_PATH], popfile[PLATFORM_MAX_PATH];
	if (!Challenge_Read(id, sizeof(id), map, sizeof(map), mission, sizeof(mission)))
	{
		LogMessage("Challenge: the mission did not load in time.");
		s_cvChallenge.SetString("");
		return Plugin_Stop;
	}
	Challenge_GetPopfile(popfile, sizeof(popfile));
	if (!StrEqual(mission, "-") && !StrEqual(popfile, mission, false))
	{
		return Plugin_Continue;
	}
	// The first report of a map goes out before its mission is loaded.
	Status_SendMap();
	LogMessage("Challenge %s: map %s and mission %s are loaded, %d s after the map start.", id, map,
		popfile[0] == '\0' ? "-" : popfile, GetTime() - s_iChallengeMapStart);
	s_cvChallenge.SetString("");
	return Plugin_Stop;
}

/** The popfile that is loaded, without its path and ".pop"; "" off MvM. */
static void Challenge_GetPopfile(char[] popfile, int maxlen)
{
	popfile[0] = '\0';
	int resource = Server_ObjectiveResource();
	if (!Server_IsPlayingMvM() || resource == -1)
	{
		return;
	}
	GetEntPropString(resource, Prop_Send, "m_iszMvMPopfileName", popfile, maxlen);
	ReplaceString(popfile, maxlen, "scripts/population/", "", false);
	ReplaceString(popfile, maxlen, ".pop", "", false);
}
