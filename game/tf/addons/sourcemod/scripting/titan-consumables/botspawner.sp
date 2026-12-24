// titan-consumables: the Bot Spawner (titantf/titan#283), called by summon.sp.
// BOTSPAWNER_COUNT TFBots join the user's team for BOTSPAWNER_SECONDS; TF2 picks
// their classes. They leave early at the round end, when the user leaves or
// changes teams, and one by one as soon as players need their slots.
//
// A fill quota would kick a bot for every one that joins, so titan-legends holds
// the bot quota as it does for its own bots (TitanLegends_HoldBotQuota): one
// owner of the hold, so a Legend or Saxton Hale at the same time cannot save the
// held value as the real one. mp_teams_unbalance_limit goes up by the number of
// bots meanwhile, so no player is moved because of them.

#define BOTSPAWNER_COUNT 3
#define BOTSPAWNER_SECONDS 180.0
#define BOTSPAWNER_COOLDOWN 300 // seconds between two on one server
#define BOTSPAWNER_COME 15.0    // a bot that is not on the team by then is not coming
#define BOTSPAWNER_NAME "Helper Bot"

static int s_iBotsUser;  // userid of the user while the bots are asked for or here (0 = none)
static int s_iBotsTeam;
static char s_sBotsEvent[SPECTACLE_EVENT_LEN]; // the consume to refund
static int s_iBotsAt;    // GetTime() of the last use (0 = never)
static float s_flBotsStart;
static bool s_bBotsCame; // one was on the team: no refund any more
static int s_iBots[BOTSPAWNER_COUNT]; // userids, 0 = not here
static int s_iBotsLimit = -1;         // mp_teams_unbalance_limit to put back, -1 = not changed
static Handle s_hBotsTimer;

/** Refusals before the consume: the item is not spent. */
bool BotSpawner_CheckUsable(int client)
{
	if (!BotSpawner_IsReady())
	{
		Titan_PrintPlain(client, "\x07FF4040The Bot Spawner is not available on this server right now. The item was not consumed.");
		return false;
	}
	if (s_iBotsUser != 0 || BotSpawner_Here() > 0)
	{
		Titan_PrintPlain(client, "\x07FF4040The bots of another Bot Spawner are still here. The item was not consumed.");
		return false;
	}
	if (Spectacle_WaitLeft(s_iBotsAt, BOTSPAWNER_COOLDOWN) > 0)
	{
		Cons_PrintCooldown(client, "Bot Spawner", Spectacle_WaitLeft(s_iBotsAt, BOTSPAWNER_COOLDOWN));
		return false;
	}
	return Summon_HasRoom(client, BOTSPAWNER_COUNT);
}

static bool BotSpawner_IsReady()
{
	return Summon_HasNative("TitanLegends_CanAddGuest") && Summon_HasNative("TitanLegends_HoldBotQuota");
}

/** Confirmed consume. False = refund. */
bool BotSpawner_Start(int client, const char[] eventId)
{
	char reason[96];
	if (s_iBotsUser != 0 || BotSpawner_Here() > 0 || !BotSpawner_IsReady()
		|| Spectacle_WaitLeft(s_iBotsAt, BOTSPAWNER_COOLDOWN) > 0
		|| Summon_FreeSlots() < BOTSPAWNER_COUNT + SUMMON_FREE_SLOTS
		|| !TitanLegends_CanAddGuest(reason, sizeof(reason)) || !TitanLegends_HoldBotQuota(true))
	{
		return false; // someone else was faster, or things changed meanwhile
	}
	s_iBotsUser = GetClientUserId(client);
	s_iBotsTeam = GetClientTeam(client);
	strcopy(s_sBotsEvent, sizeof(s_sBotsEvent), eventId);
	s_iBotsAt = GetTime();
	s_flBotsStart = GetEngineTime();
	s_bBotsCame = false;
	BotSpawner_RaiseLimit();
	for (int i = 1; i <= BOTSPAWNER_COUNT; i++)
	{
		ServerCommand("tf_bot_add 1 %s hard \"%s %d\"", s_iBotsTeam == 3 ? "blue" : "red", BOTSPAWNER_NAME, i);
	}
	s_hBotsTimer = CreateTimer(1.0, Timer_BotSpawner, _, TIMER_REPEAT);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07B36BFFBot Spawner\x01: %d bots help %s for %d minutes!", name, BOTSPAWNER_COUNT,
		s_iBotsTeam == 3 ? "BLU" : "RED", RoundToFloor(BOTSPAWNER_SECONDS / 60.0));
	LogMessage("Bot Spawner: %L called %d bots to team %d", client, BOTSPAWNER_COUNT, s_iBotsTeam);
	return true;
}

/** A bot connected: one of ours by its name? */
void BotSpawner_OnPutInServer(int client)
{
	if (!IsFakeClient(client))
	{
		return;
	}
	char name[MAX_NAME_LENGTH], wanted[32];
	GetClientName(client, name, sizeof(name));
	for (int i = 0; i < BOTSPAWNER_COUNT; i++)
	{
		FormatEx(wanted, sizeof(wanted), "%s %d", BOTSPAWNER_NAME, i + 1);
		if (StrContains(name, wanted) == -1)
		{
			continue;
		}
		if (s_iBotsUser == 0 || s_iBots[i] != 0)
		{
			KickClient(client, "%s", "The bot left"); // nobody waits for it now
			return;
		}
		s_iBots[i] = GetClientUserId(client);
		RequestFrame(BotSpawner_Pin); // tf_bot_add raises the quota itself after this
		return;
	}
}

/** The quota follows the bots that are here, so TF2 neither adds nor kicks one. */
public void BotSpawner_Pin(any data)
{
	if (s_iBotsUser != 0 && Summon_HasNative("TitanLegends_HoldBotQuota"))
	{
		TitanLegends_HoldBotQuota(true);
	}
	else if (BotSpawner_Here() == 0)
	{
		BotSpawner_Release();
	}
}

/** The quota and the balance limit go back to what they were. */
static void BotSpawner_Release()
{
	BotSpawner_RestoreLimit();
	if (Summon_HasNative("TitanLegends_HoldBotQuota"))
	{
		TitanLegends_HoldBotQuota(false);
	}
}

static int BotSpawner_Here()
{
	int count = 0;
	for (int i = 0; i < BOTSPAWNER_COUNT; i++)
	{
		if (s_iBots[i] != 0)
		{
			count++;
		}
	}
	return count;
}

public Action Timer_BotSpawner(Handle timer)
{
	char why[48];
	if (!BotSpawner_IsOver(why, sizeof(why)))
	{
		BotSpawner_Pin(0);
		return Plugin_Continue;
	}
	s_hBotsTimer = null; // this timer ends now; BotSpawner_End must not delete it
	BotSpawner_End(why);
	return Plugin_Stop;
}

/** One look at the bots; true with the reason when they have to go. */
static bool BotSpawner_IsOver(char[] why, int maxlen)
{
	float age = GetEngineTime() - s_flBotsStart;
	int user = GetClientOfUserId(s_iBotsUser);
	if (user == 0 || !IsClientInGame(user) || GetClientTeam(user) != s_iBotsTeam)
	{
		strcopy(why, maxlen, "you left the team");
		return true;
	}
	if (age >= BOTSPAWNER_SECONDS)
	{
		strcopy(why, maxlen, "the time is up");
		return true;
	}
	bool full = Summon_FreeSlots() < SUMMON_FREE_SLOTS;
	for (int i = BOTSPAWNER_COUNT - 1; i >= 0; i--)
	{
		int bot = GetClientOfUserId(s_iBots[i]);
		if (bot == 0 || !IsClientInGame(bot))
		{
			s_iBots[i] = 0;
			continue;
		}
		if (GetClientTeam(bot) == s_iBotsTeam)
		{
			s_bBotsCame = true;
			if (!full)
			{
				continue;
			}
			full = false; // one bot makes room, then the next look
		}
		else if (GetClientTeam(bot) < 2 && age < BOTSPAWNER_COME)
		{
			continue; // still joining
		}
		KickClient(bot, "%s", "The bot left");
	}
	strcopy(why, maxlen, s_bBotsCame ? "players needed the slots" : "no bot could join");
	return BotSpawner_Here() == 0 && age >= BOTSPAWNER_COME;
}

/** The bots go. Refunded when none ever was on the team. */
void BotSpawner_End(const char[] why)
{
	if (s_iBotsUser == 0)
	{
		return;
	}
	int userid = s_iBotsUser;
	s_iBotsUser = 0;
	delete s_hBotsTimer;
	for (int i = 0; i < BOTSPAWNER_COUNT; i++)
	{
		int bot = GetClientOfUserId(s_iBots[i]);
		if (bot != 0 && IsClientInGame(bot))
		{
			s_bBotsCame = s_bBotsCame || GetClientTeam(bot) == s_iBotsTeam;
			KickClient(bot, "%s", "The bot left");
		}
		else
		{
			s_iBots[i] = 0;
		}
	}
	BotSpawner_Pin(0); // with bots still here the last one to leave does it
	if (s_bBotsCame)
	{
		Titan_PrintPlainAll("The bots of the \x07B36BFFBot Spawner\x01 left.");
		LogMessage("Bot Spawner: the bots left (%s)", why);
		return;
	}
	s_iBotsAt = 0;
	Summon_Refund(userid, s_sBotsEvent, BOTSPAWNER_FUNCTION, "Bot Spawner", why);
}

/** Map end and plugin unload: nobody is here to see the last bot leave. */
void BotSpawner_Shutdown(const char[] why)
{
	bool held = s_iBotsUser != 0 || BotSpawner_Here() > 0;
	BotSpawner_End(why);
	for (int i = 0; i < BOTSPAWNER_COUNT; i++)
	{
		s_iBots[i] = 0;
	}
	if (held)
	{
		BotSpawner_Release();
	}
}

void BotSpawner_ResetClient(int client)
{
	int userid = GetClientUserId(client);
	for (int i = 0; i < BOTSPAWNER_COUNT; i++)
	{
		if (s_iBots[i] == userid)
		{
			s_iBots[i] = 0;
			RequestFrame(BotSpawner_Pin); // it still counts until it is gone
			return;
		}
	}
	if (s_iBotsUser == userid)
	{
		BotSpawner_End("you left the server");
	}
}

/** The bots do not count for the team balance. A limit of 0 means there is none. */
static void BotSpawner_RaiseLimit()
{
	ConVar limit = FindConVar("mp_teams_unbalance_limit");
	if (limit != null && s_iBotsLimit == -1 && limit.IntValue > 0)
	{
		s_iBotsLimit = limit.IntValue;
		BotSpawner_SetLimit(limit, s_iBotsLimit + BOTSPAWNER_COUNT);
	}
}

static void BotSpawner_RestoreLimit()
{
	ConVar limit = FindConVar("mp_teams_unbalance_limit");
	if (limit != null && s_iBotsLimit != -1 && limit.IntValue == s_iBotsLimit + BOTSPAWNER_COUNT)
	{
		BotSpawner_SetLimit(limit, s_iBotsLimit);
	}
	s_iBotsLimit = -1; // a value someone else set meanwhile stays
}

/** Without the chat notice of a changed server setting. */
static void BotSpawner_SetLimit(ConVar limit, int value)
{
	int flags = limit.Flags;
	limit.Flags = flags & ~FCVAR_NOTIFY;
	limit.IntValue = value;
	limit.Flags = flags;
}
