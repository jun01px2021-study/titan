// titan-server: the titan Steam bot on the idle server (titantf/titan#1332).
// While the trade bot has no work, its Steam account shows TF2 on this server. No real game runs on that
// account, so one of the server's own bots carries its name: players who follow Join Game find it here.
// When the Steam bot goes off to work, the named bot leaves, and it comes back a while after the work.
//   - the signal is the account's public Steam status, asked once a minute (Steam renews it every two minutes).
//     Which account it is comes from the website (/api/tradebot/config). Only public data: no key, no login;
//   - it is a normal TF2 bot: BOT in the player list, no account, counted as a bot everywhere, earns nothing.
//     It counts toward the 8 of the match, so it takes the place of a nameless bot;
//   - it is known by its user id: another plugin can rename it, and a bot that was looked for by name was then
//     added again every 30 seconds until the server was full (#1864). titan-chat leaves its name alone;
//   - it is there while at least one player is on, also with 8 or more of them, and never takes the last slots;
//   - it is not there while the account itself plays here as a target (farm-target.sp, #1950).
// idle-bots.sp calls IdleName_Tick every 5 seconds, on an idle server only.

#define IDLE_NAME_CONFIG_URL "https://titan.tf/api/tradebot/config"
#define IDLE_NAME_STATUS_URL "https://steamcommunity.com/miniprofile/%u/json"
#define IDLE_NAME_GAME "Team Fortress 2"
#define IDLE_NAME_DEFAULT "Titan Bot"

/** Seconds between two looks at the Steam status. */
#define IDLE_NAME_ASK_EVERY 60
/** Without an answer for this long the named bot leaves: nobody knows where the Steam bot is. */
#define IDLE_NAME_TRUST 300
/** It leaves for a player when only the last slot is free. When it joins: IdleName_CanJoin (pure.sp). */
#define IDLE_NAME_SLOTS_LEAVE 1

static int s_iNameAccount;      // Steam account number of the trade bot, 0 = not known yet
static int s_iNameAsked;        // when the last question went out
static int s_iNameAnswered;     // when Steam last answered
static int s_iNameAdded;        // when the bot was last added
static int s_iNameBot;          // user id of our bot, 0 = none
static bool s_bNameJoining;     // the next bot that joins is ours
static bool s_bNameIdle;        // the last answer: the account shows TF2
static char s_sNameSteam[MAX_NAME_LENGTH] = IDLE_NAME_DEFAULT;   // its name on Steam
static char s_sNameBot[MAX_NAME_LENGTH] = IDLE_NAME_DEFAULT;     // the name our bot joined with

void IdleName_RegisterNatives()
{
	CreateNative("Titan_BotKeepsName", Native_BotKeepsName);
}

public any Native_BotKeepsName(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	return s_iNameBot != 0 && client > 0 && GetClientOfUserId(s_iNameBot) == client;
}

/** Runs inside `tf_bot_add`, before the bot spawns and before anyone can rename it. */
void IdleName_OnClientPutInServer(int client)
{
	if (s_bNameJoining && IsFakeClient(client))
	{
		s_bNameJoining = false;
		s_iNameBot = GetClientUserId(client);
	}
}

/** Bots on the server; `nameless` gets one that can make room for ours, 0 = none. */
static int IdleName_CountBots(int &nameless)
{
	int bots;
	nameless = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || IsClientSourceTV(client) || IsClientReplay(client)
			|| IsClientInKickQueue(client))
		{
			continue;
		}
		bots++;
#if defined TITAN_LIVETEST
		if (IdleBots_Spares(client))
		{
			continue; // stands in for a player
		}
#endif
		nameless = client;
	}
	return bots;
}

/** Our bot, 0 when it is not here. */
static int IdleName_Bot()
{
	int client = s_iNameBot != 0 ? GetClientOfUserId(s_iNameBot) : 0;
	if (client != 0 && IsClientInGame(client) && !IsClientInKickQueue(client))
	{
		return client;
	}
	// After a reload of this plugin only the name is left to go by.
	client = IdleName_Find(s_sNameBot);
	s_iNameBot = client != 0 ? GetClientUserId(client) : 0;
	return client;
}

/** `players`: people on the server. */
void IdleName_Tick(int players)
{
	int now = GetTime();
	if (now - s_iNameAsked >= IDLE_NAME_ASK_EVERY)
	{
		s_iNameAsked = now;
		IdleName_Ask();
	}
	int bot = IdleName_Bot();
	int left = MaxClients - GetClientCount(false);
	if (!IdleName_Wanted(now) || players == 0 || left < IDLE_NAME_SLOTS_LEAVE)
	{
		if (bot != 0)
		{
			LogMessage("Idle bots: %s leaves (Steam bot idle: %s, players: %d, free slots: %d)", s_sNameBot,
				IdleName_Wanted(now) ? "yes" : "no", players, left);
			KickClient(bot, "%s", "Back soon");
		}
		return;
	}
	int nameless, bots = IdleName_CountBots(nameless);
	if (!IdleName_CanJoin(bot != 0, bots, left, now - s_iNameAdded) || (bots >= IDLE_NAME_BOTS_MAX && nameless == 0))
	{
		return;
	}
	s_iNameAdded = now;
	strcopy(s_sNameBot, sizeof(s_sNameBot), s_sNameSteam);
	// Its place is free before it joins, so there is never a bot too many. Without this the bot manager
	// sends a nameless one away a moment later.
	if (nameless != 0)
	{
		KickClient(nameless, "%s", "Makes room");
	}
	// noquota: the bot manager does not send this one away when players join.
	// ServerExecute: it joins now, so the bot that joins until then is ours.
	ServerCommand("tf_bot_add 1 heavyweapons noquota \"%s\"", s_sNameBot);
	s_bNameJoining = true;
	ServerExecute();
	s_bNameJoining = false;
	if (s_iNameBot == 0)
	{
		LogMessage("Idle bots: %s did not join", s_sNameBot);
		return;
	}
	LogMessage("Idle bots: %s joins, the Steam bot is idle on this server", s_sNameBot);
}

/** Steam account number of the trade bot, 0 = not known yet. */
int IdleName_Account()
{
	return s_iNameAccount;
}

static bool IdleName_Wanted(int now)
{
	if (FarmTarget_Trades() && FarmTarget_Find() != 0)
	{
		return false;
	}
#if defined TITAN_LIVETEST
	// The workflow cannot make the real account idle: this bot stands in for its Steam status.
	return now > 0 && IdleName_Find("AFK dummy idle") != 0;
#else
	return s_bNameIdle && now - s_iNameAnswered < IDLE_NAME_TRUST;
#endif
}

/** Bots only: a player who took the name is not ours to send away. */
int IdleName_Find(const char[] wanted)
{
	char name[MAX_NAME_LENGTH];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && IsFakeClient(client) && !IsClientInKickQueue(client)
			&& GetClientName(client, name, sizeof(name)) && StrEqual(name, wanted))
		{
			return client;
		}
	}
	return 0;
}

static void IdleName_Ask()
{
	char url[128];
	strcopy(url, sizeof(url), IDLE_NAME_CONFIG_URL);
	if (s_iNameAccount != 0)
	{
		FormatEx(url, sizeof(url), IDLE_NAME_STATUS_URL, s_iNameAccount);
	}
	HTTPRequest request = new HTTPRequest(url);
	request.Timeout = 10;
	if (s_iNameAccount == 0)
	{
		request.Get(IdleName_OnConfig);
	}
	else
	{
		request.Get(IdleName_OnStatus);
	}
}

public void IdleName_OnConfig(HTTPResponse response, any value, const char[] error)
{
	// Status first: Data raises a native error on a body that is not JSON.
	if (error[0] != '\0' || response.Status != HTTPStatus_OK)
	{
		LogMessage("Idle bots: the website did not say which Steam account the trade bot has (%d) %s", response.Status, error);
		return;
	}
	JSONObject config = view_as<JSONObject>(response.Data);
	char id[24];
	if (config == null || !config.HasKey("botSteamId") || config.IsNull("botSteamId")
		|| !config.GetString("botSteamId", id, sizeof(id)) || SteamId64_Account(id) == 0)
	{
		return;
	}
	s_iNameAccount = SteamId64_Account(id);
	s_iNameAsked = 0;
}

public void IdleName_OnStatus(HTTPResponse response, any value, const char[] error)
{
	if (error[0] != '\0' || response.Status != HTTPStatus_OK)
	{
		return; // the last answer counts for IDLE_NAME_TRUST seconds
	}
	JSONObject profile = view_as<JSONObject>(response.Data);
	if (profile == null || !profile.HasKey("persona_name"))
	{
		return;
	}
	char text[128];
	profile.GetString("persona_name", text, sizeof(text));
	IdleName_Clean(text, s_sNameSteam, sizeof(s_sNameSteam));
	text[0] = '\0';
	if (profile.HasKey("in_game") && !profile.IsNull("in_game"))
	{
		JSONObject game = view_as<JSONObject>(profile.Get("in_game"));
		game.GetString("name", text, sizeof(text));
		delete game;
	}
	bool idle = StrEqual(text, IDLE_NAME_GAME);
	if (idle != s_bNameIdle || s_iNameAnswered == 0)
	{
		LogMessage("Idle bots: Steam shows %s %s", s_sNameSteam, idle ? "in TF2, so it is idle" : "not in TF2, so it is busy or away");
	}
	s_bNameIdle = idle;
	s_iNameAnswered = GetTime();
}

/** The name goes into a server command, so only letters, digits, spaces and . _ - stay. */
static void IdleName_Clean(const char[] name, char[] out, int maxlen)
{
	int length;
	for (int i = 0; name[i] != '\0' && length < maxlen - 1; i++)
	{
		int c = name[i];
		if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == ' ' || c == '.' || c == '_' || c == '-')
		{
			out[length++] = name[i];
		}
	}
	out[length] = '\0';
	TrimString(out);
	if (out[0] == '\0')
	{
		strcopy(out, maxlen, IDLE_NAME_DEFAULT);
	}
}
