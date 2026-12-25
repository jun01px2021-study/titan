// titan-spyops: start, clock, end and the staff command.

#define CONTROL_SPOTS 4 // the three contacts and the bomb

static Handle s_hTimer;
static int s_iTicks;
static int s_iEmpty;       // seconds without people on RED or BLU
static int s_iStarter;     // user id of who started it, 0 the server
static bool s_bHooked;
static char s_sLast[160] = "none on this map";  // how the last one went, for `status`

public Action Command_SpyOps(int client, int args)
{
	char word[16];
	GetCmdArg(1, word, sizeof(word));
	if (StrEqual(word, "stop", false))
	{
		if (g_Phase == SpyPhase_Off)
		{
			ReplyToCommand(client, "%sNo spy operation runs.", TITAN_TAG_PLAIN);
			return Plugin_Handled;
		}
		LogAction(client, -1, "\"%L\" stopped the spy operation", client);
		Control_CallOff("staff stopped it");
		ReplyToCommand(client, "%sStopped, nobody is paid.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	bool test = StrEqual(word, "test", false);
	if (!test && !StrEqual(word, "start", false))
	{
		Control_Status(client);
		return Plugin_Handled;
	}
	if (g_Phase != SpyPhase_Off)
	{
		ReplyToCommand(client, "%sA spy operation runs already: sm_spyops stop first.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	char reason[128];
	if (!Control_CanStart(test, reason, sizeof(reason)))
	{
		ReplyToCommand(client, "%sNot started: %s.", TITAN_TAG_PLAIN, reason);
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" started a spy operation%s", client, test ? " (test, pays nothing)" : "");
	g_bTest = test;
	g_Phase = SpyPhase_Asking;
	s_iStarter = client == 0 ? 0 : GetClientUserId(client);
	RequestFrame(Frame_ControlAsk); // not inside a command, see Server_ContractRuns
	ReplyToCommand(client, "%s%s starts in a moment%s. sm_spyops status says more.", TITAN_TAG_PLAIN, SPY_NAME, test ? " as a test: it pays nothing" : "");
	return Plugin_Handled;
}

static bool Control_CanStart(bool test, char[] reason, int maxlen)
{
	if (!Server_CanRun(reason, maxlen))
	{
		return false;
	}
	int red = Spy_CountPeople(0), blu = Spy_CountPeople(1);
	if (test)
	{
		if (red + blu < 1)
		{
			strcopy(reason, maxlen, "somebody has to be on RED or BLU");
			return false;
		}
		return true;
	}
	if (g_bMapPaid)
	{
		strcopy(reason, maxlen, "one was won and paid on this map already, sm_spyops test pays nothing");
		return false;
	}
	if (!Rules_EnoughPlayers(red, blu, g_cvMinPlayers.IntValue))
	{
		FormatEx(reason, maxlen, "it needs %d people with at least one on each team, sm_spyops test runs with one", g_cvMinPlayers.IntValue);
		return false;
	}
	return true;
}

static void Control_Status(int client)
{
	if (g_Phase == SpyPhase_Off)
	{
		char reason[128];
		bool can = Control_CanStart(false, reason, sizeof(reason));
		ReplyToCommand(client, "%sOff. Last operation: %s.", TITAN_TAG_PLAIN, s_sLast);
		ReplyToCommand(client, "%s%s%s.", TITAN_TAG_PLAIN, can ? "It can start: sm_spyops start, or test for one without rewards" : "It cannot start with rewards: ", can ? "" : reason);
		return;
	}
	if (g_Phase != SpyPhase_Live)
	{
		ReplyToCommand(client, "%s%s is about to start%s.", TITAN_TAG_PLAIN, SPY_NAME, g_bTest ? " (test, pays nothing)" : "");
		return;
	}
	static const char stages[][] = { "looks for the handler", "looks for the clerk", "is at the bomb" };
	ReplyToCommand(client, "%s%s%s, %d s left. RED %s (%d percent), BLU %s (%d percent).", TITAN_TAG_PLAIN, SPY_NAME, g_bTest ? " (test, pays nothing)" : "", g_iTimeLeft,
		stages[view_as<int>(g_Stage[0])], Bomb_Percent(0), stages[view_as<int>(g_Stage[1])], Bomb_Percent(1));
}

/** The starter hears why it did not begin; the server log has it too. */
static void Control_Refuse(const char[] reason)
{
	int client = s_iStarter == 0 ? 0 : GetClientOfUserId(s_iStarter);
	FormatEx(s_sLast, sizeof(s_sLast), "not started, %s", reason);
	LogMessage("Spy operation not started: %s", reason);
	Control_Stop(true);
	if (client > 0 && IsClientInGame(client))
	{
		Titan_PrintToChat(client, "Not started: %s.", reason);
	}
}

public void Frame_ControlAsk()
{
	if (g_Phase != SpyPhase_Asking)
	{
		return;
	}
	if (Server_ContractRuns())
	{
		Control_Refuse("a team contract runs, wait for its end (or sm_forcecontract stop)");
		return;
	}
	Server_HoldContracts();
	for (int i = 0; i < 2; i++)
	{
		g_Stage[i] = SpyStage_Handler;
		g_bWire[i] = false;
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		g_iHelp[i] = 0;
	}
	if (!g_bSpotsRead)
	{
		TitanSpots_OnMapStart();
		g_bSpotsRead = true;
	}
	g_iTimeLeft = SPY_READ_SECONDS;
	s_iTicks = 0;
	s_iEmpty = 0;
	s_hTimer = CreateTimer(SPY_TICK, Timer_ControlTick, _, TIMER_REPEAT);
}

/** titan/spots knows where players can walk, or will not find out. Usually another plugin asked for it long before. */
static bool Control_MapIsRead()
{
	float one[1][3];
	TitanSpots_NavCandidates(one, sizeof(one));
	return g_iTitanSpotsWalk != 0;
}

static void Control_Announce()
{
	if (GameRules_GetRoundState() != RoundState_RoundRunning)
	{
		Control_Refuse("the round is over");
		return;
	}
	Control_Precache();
	if (!Control_Place())
	{
		Control_Refuse("there is no room for it on this map");
		return;
	}
	g_Phase = SpyPhase_Count;
	g_iTimeLeft = SPY_COUNTDOWN;
	Hud_Start();
	Control_Hook();
	Spy_Sound(-1, SPY_SOUND_START);
	Titan_PrintPlainAll(TITAN_COLOR_GOLD ... "%s" ... TITAN_COLOR_DEFAULT ... ": a bomb is hidden on this map, and two crews want to be the one that stops it.", SPY_NAME);
	if (g_bTest)
	{
		Titan_PrintPlainAll("This is a staff test: it pays nothing.");
	}
	Hud_Draw();
}

static void Control_Precache()
{
	Contacts_Precache();
	Bomb_Precache();
	PrecacheSound(SPY_SOUND_START, true);
	PrecacheSound(SPY_SOUND_LINE, true);
	PrecacheSound(SPY_SOUND_HEARD, true);
	PrecacheSound(SPY_SOUND_WON, true);
}

/** The three contacts and the bomb, as far apart as the map allows. */
static bool Control_Place()
{
	static const float spacings[] = { 900.0, 600.0, 350.0 };
	float spots[CONTROL_SPOTS][3];
	TitanSpotSource sources[CONTROL_SPOTS];
	TitanSpotOptions opt;
	for (int i = 0; i < sizeof(spacings); i++)
	{
		opt.Init();
		opt.count = CONTROL_SPOTS;
		opt.minSpacing = spacings[i];
		opt.remember = false;
		if (TitanSpots_Find(spots, sources, opt) == CONTROL_SPOTS)
		{
			return Contacts_Place(spots) && Bomb_Place(spots[CONTROL_SPOTS - 1]);
		}
	}
	return false;
}

/** The countdown is over. A goal contract that was announced just before the start shows only now: ask once more. */
static void Control_Go()
{
	Server_ReleaseContracts();
	bool runs = Server_ContractRuns();
	Server_HoldContracts();
	if (runs)
	{
		Control_CallOff("a team contract runs");
		return;
	}
	g_Phase = SpyPhase_Live;
	g_iTimeLeft = g_cvTime.IntValue;
	s_iTicks = 0;
	Reward_Start(g_iTimeLeft);
	Titan_PrintPlainAll("Find your contact: Agent Thimble has the briefing. The first crew to defuse the bomb wins.");
	Contacts_Mark();
	Hud_Draw();
}

public Action Timer_ControlTick(Handle timer)
{
	if (timer != s_hTimer || g_Phase == SpyPhase_Off)
	{
		return Plugin_Stop; // over, or a newer one has its own timer
	}
	s_iTicks++;
	bool second = s_iTicks % 2 == 0;
	if (second)
	{
		g_iTimeLeft--;
		Server_KeepContracts();
		s_iEmpty = Spy_CountPeople(0) + Spy_CountPeople(1) > 0 ? 0 : s_iEmpty + 1;
		if (s_iEmpty >= SPY_EMPTY_SECONDS)
		{
			Control_CallOff("nobody is here");
			return Plugin_Stop;
		}
	}
	if (g_Phase == SpyPhase_Asking)
	{
		if (second && (g_iTimeLeft <= 0 || Control_MapIsRead()))
		{
			Control_Announce();
		}
		return g_Phase == SpyPhase_Off ? Plugin_Stop : Plugin_Continue;
	}
	if (g_Phase == SpyPhase_Count)
	{
		if (second && g_iTimeLeft <= 0)
		{
			Control_Go();
		}
		else if (second)
		{
			Hud_Draw();
		}
		return g_Phase == SpyPhase_Off ? Plugin_Stop : Plugin_Continue;
	}
	Control_LiveTick(second);
	return g_Phase == SpyPhase_Off ? Plugin_Stop : Plugin_Continue;
}

static void Control_LiveTick(bool second)
{
	Contacts_Tick();
	int winner = Bomb_Tick(); // before the clock: a bar that is full on the last tick wins
	if (winner >= 0)
	{
		Control_Won(winner);
		return;
	}
	if (g_iTimeLeft <= 0)
	{
		Control_Lost();
		return;
	}
	if (SideQuest_DefuseBeeps(g_iTimeLeft, s_iTicks))
	{
		Bomb_Beep();
	}
	if (s_iTicks % SPY_MARK_TICKS == 0)
	{
		Contacts_Mark();
		Bomb_Mark();
	}
	if (second)
	{
		Bomb_Ring();
		Hud_Draw();
	}
}

static void Control_Won(int winner)
{
	strcopy(s_sLast, sizeof(s_sLast), winner == 0 ? "RED stopped the bomb" : "BLU stopped the bomb");
	LogMessage("Spy operation: %s", s_sLast);
	Reward_End(winner);
	Spy_Sound(-1, SPY_SOUND_WON);
	Titan_PrintPlainAll(TITAN_COLOR_GOOD ... "%s crew stopped the bomb." ... TITAN_COLOR_DEFAULT ... " The depot is safe, and the Squirrel still has to pay for his crates.", winner == 0 ? "RED's" : "BLU's");
	Control_Stop(true);
}

static void Control_Lost()
{
	strcopy(s_sLast, sizeof(s_sLast), "the bomb went off");
	LogMessage("Spy operation: %s", s_sLast);
	Bomb_Explode();
	Reward_End(-1);
	Titan_PrintPlainAll(TITAN_COLOR_BAD ... "The bomb went off." ... TITAN_COLOR_DEFAULT ... " The depot is gone, and the Squirrel names his price. Nobody is paid.");
	Control_Stop(true);
}

/** Ends without a winner: staff, the end of the round, nobody here, or a team contract. */
static void Control_CallOff(const char[] reason)
{
	FormatEx(s_sLast, sizeof(s_sLast), "called off, %s", reason);
	LogMessage("Spy operation called off: %s", reason);
	if (g_Phase != SpyPhase_Asking)
	{
		Titan_PrintPlainAll("%s is called off: %s. Nobody is paid.", SPY_NAME, reason);
	}
	Control_Stop(true);
}

/** Everything as before. An end that was not sent yet goes out as failed. `undo` false: the map takes the props. */
void Control_Stop(bool undo)
{
	if (g_Phase == SpyPhase_Off)
	{
		return;
	}
	Reward_End(-1);
	g_Phase = SpyPhase_Off;
	s_hTimer = null; // it ends itself
	g_iTimeLeft = 0;
	if (undo)
	{
		Contacts_Remove();
		Bomb_Remove();
		TitanSpots_Cleanup(); // made again when it is needed
	}
	else
	{
		strcopy(s_sLast, sizeof(s_sLast), "none on this map");
	}
	Hud_Stop();
	Control_Unhook();
	Server_ReleaseContracts();
}

static void Control_Hook()
{
	if (s_bHooked)
	{
		return;
	}
	s_bHooked = true;
	HookEvent("teamplay_round_win", Event_ControlRound, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_stalemate", Event_ControlRound, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Event_ControlRound, EventHookMode_PostNoCopy);
	HookEvent("player_team", Event_ControlTeam);
	HookEvent("player_death", Event_ControlDeath);
}

static void Control_Unhook()
{
	if (!s_bHooked)
	{
		return;
	}
	s_bHooked = false;
	UnhookEvent("teamplay_round_win", Event_ControlRound, EventHookMode_PostNoCopy);
	UnhookEvent("teamplay_round_stalemate", Event_ControlRound, EventHookMode_PostNoCopy);
	UnhookEvent("teamplay_round_start", Event_ControlRound, EventHookMode_PostNoCopy);
	UnhookEvent("player_team", Event_ControlTeam);
	UnhookEvent("player_death", Event_ControlDeath);
}

/** Next frame: a hook is not removed while its own event runs. */
public void Event_ControlRound(Event event, const char[] name, bool dontBroadcast)
{
	RequestFrame(Frame_ControlRound);
}

public void Frame_ControlRound()
{
	if (g_Phase != SpyPhase_Off)
	{
		Control_CallOff("the round is over");
	}
}

/** Help counts for the team it was given to. */
public void Event_ControlTeam(Event event, const char[] name, bool dontBroadcast)
{
	g_iHelp[GetClientOfUserId(event.GetInt("userid"))] = 0;
}

public void Event_ControlDeath(Event event, const char[] name, bool dontBroadcast)
{
	if (g_Phase != SpyPhase_Live || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0)
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (victim > 0 && attacker > 0)
	{
		Bomb_OnDeath(victim, attacker);
	}
}
