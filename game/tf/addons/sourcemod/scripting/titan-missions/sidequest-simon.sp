// titan-missions: "Titan.TF says" (#1245, #215), a Simon says game for both
// teams together. Everyone alive at the start is in, AFK players and bots are
// not. A call that starts with "Titan.TF says" must be followed, one without it
// is a trap. A wrong or a missing move puts a player out of this game, and that
// is all it does. Whoever followed every call is paid like the helpers of any
// team contract, with a burst of confetti (TF2's own particle and sound).
//
// Three ways to start it, one game:
//   the draw            a kind like any other (titan_sidequests_weights simon=0 leaves it out)
//   sm_titansays        staff, the real game with its reward; sm_forcecontract simon is the unpaid test
//   the Simon Says item titan-consumables/simon.sp, through the two natives below
// It never starts on MvM, during a boss fight or a vote, or while another team
// contract runs. The rules are in sidequest-simon-rules.sp.

native bool NativeVotes_IsVoteInProgress(); // optional (titan-missions.sp)

#define SQ_SIMON_CONFETTI "bday_confetti"
#define SQ_SIMON_HORN "Game.HappyBirthdayNoiseMaker"
#define SQ_SIMON_BEEP "buttons/blip1.wav"

#define SQ_SIMON_OFF 0
#define SQ_SIMON_READY 1 // before the first call and between two
#define SQ_SIMON_OPEN 2

static int s_iSqSimonPhase = SQ_SIMON_OFF;
static float s_flSqSimonNext;     // game time the phase ends
static float s_flSqSimonOpenedAt; // game time of the open call
static int s_iSqSimonCalls;       // calls closed so far
static int s_iSqSimonTraps;       // traps so far
static int s_iSqSimonAction = SQ_SIMON_NO_ACTION;
static bool s_bSqSimonTrap;
static int s_iSqSimonJoined;      // players at the start
static bool s_bSqSimonIn[MAXPLAYERS + 1];
static bool s_bSqSimonDone[MAXPLAYERS + 1]; // followed the open call
static int s_iSqSimonDid[MAXPLAYERS + 1];   // what they did at the last read

void SideQuestSimon_Init()
{
	RegAdminCmd("sm_titansays", Command_TitanSays, ADMFLAG_GENERIC, "Start a game of Titan.TF says now, for everyone alive, with its normal reward. sm_forcecontract stop ends it.");
}

void SideQuestSimon_OnMapStart()
{
	SideQuestSimon_End();
	PrecacheSound(SQ_SIMON_BEEP, true);
	PrecacheScriptSound(SQ_SIMON_HORN);
	Titan_PrecacheParticle(SQ_SIMON_CONFETTI);
}

void SideQuestSimon_End()
{
	s_iSqSimonPhase = SQ_SIMON_OFF;
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bSqSimonIn[client] = false;
	}
}

void SideQuestSimon_OnClientDisconnect(int client)
{
	s_bSqSimonIn[client] = false;
}

/** On RED or BLU and playing: no bots, no AFK players, no spectators. */
static bool SideQuestSimon_Plays(int client)
{
	return SideQuestRole_Rank(client) != SQ_ROLE_NEVER && GetClientTeam(client) > view_as<int>(TFTeam_Spectator);
}

/** A vote is on screen: SourceMod's, NativeVotes' or TF2's own. */
static bool SideQuestSimon_VoteRuns()
{
	if (IsVoteInProgress())
	{
		return true;
	}
	if (GetFeatureStatus(FeatureType_Native, "NativeVotes_IsVoteInProgress") == FeatureStatus_Available && NativeVotes_IsVoteInProgress())
	{
		return true;
	}
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "vote_controller")) != -1)
	{
		if (HasEntProp(entity, Prop_Send, "m_iActiveIssueIndex") && GetEntProp(entity, Prop_Send, "m_iActiveIssueIndex") != -1
			&& GetEntProp(entity, Prop_Send, "m_nPotentialVotes") > 0)
		{
			return true;
		}
	}
	return false;
}

/** A boss is alive: one of TF2's, a titan legend, or a player who used a "Be the" item. */
static bool SideQuestSimon_BossUp()
{
	static const char bosses[][] = { "tank_boss", "eyeball_boss", "headless_hatman", "merasmus" };
	for (int i = 0; i < sizeof(bosses); i++)
	{
		if (FindEntityByClassname(-1, bosses[i]) != -1)
		{
			return true;
		}
	}
	if (GetFeatureStatus(FeatureType_Native, "TitanLegends_GuestCount") == FeatureStatus_Available && TitanLegends_GuestCount() > 0)
	{
		return true;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && IsPlayerAlive(client) && Titan_IsPlayerBoss(client))
		{
			return true;
		}
	}
	return false;
}

/** May the game start now, whoever asks? The checks that are its own; `why` when not. */
bool SideQuestSimon_CanStart(char[] why, int maxlen)
{
	int mode = SideQuest_ModeNow();
	if (!SideQuest_FitsMode(SQ_KIND_SIMON, mode))
	{
		SideQuest_MisfitWhy(SQ_KIND_SIMON, mode, why, maxlen);
		return false;
	}
	if (SideQuestSimon_VoteRuns())
	{
		strcopy(why, maxlen, "a vote is running");
		return false;
	}
	if (SideQuestSimon_BossUp())
	{
		strcopy(why, maxlen, "a boss fight is on");
		return false;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (SideQuestSimon_Plays(client) && IsPlayerAlive(client))
		{
			return true;
		}
	}
	strcopy(why, maxlen, "nobody who plays is alive");
	return false;
}

bool SideQuestSimon_Setup(char[] why, int maxlen)
{
	SideQuestSimon_End();
	if (!SideQuestSimon_CanStart(why, maxlen))
	{
		return false;
	}
	s_iSqSimonJoined = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (SideQuestSimon_Plays(client) && IsPlayerAlive(client))
		{
			s_bSqSimonIn[client] = true;
			s_iSqSimonDid[client] = SQ_SIMON_UNSEEN;
			s_iSqSimonJoined++;
		}
	}
	s_iSqSimonCalls = 0;
	s_iSqSimonTraps = 0;
	s_iSqSimonAction = SQ_SIMON_NO_ACTION;
	s_bSqSimonTrap = false;
	s_iSqSimonPhase = SQ_SIMON_READY;
	s_flSqSimonNext = GetGameTime() + SQ_SIMON_LEAD;
	g_flSqGoal = float(SQ_SIMON_CALLS);
	strcopy(g_sSqGoal, sizeof(g_sSqGoal), "Do every call that starts with \"Titan.TF says\"");
	Titan_PrintPlainAll("%sTitan.TF says\x01: taunt, crouch, jump or pull out your melee weapon when the call starts with \"Titan.TF says\". If it does not, do nothing. A wrong move only puts you out of this game.", QL_COLOR_MYTHIC);
	LogMessage("Titan.TF says: %d players are in", s_iSqSimonJoined);
	return true;
}

static int SideQuestSimon_Standing()
{
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bSqSimonIn[client])
		{
			count++;
		}
	}
	return count;
}

/** `client` is out of this game: no reward, nothing else happens to them. */
static void SideQuestSimon_Out(int client, const char[] why)
{
	s_bSqSimonIn[client] = false;
	PrintCenterText(client, "%s\n \nYou are out of this game", why);
	Titan_PrintPlain(client, "%s You are out of this game of Titan.TF says.", why);
}

static void SideQuestSimon_Open()
{
	int action = SideQuest_SimonAction(s_iSqSimonAction, GetRandomInt(0, 9999));
	s_bSqSimonTrap = SideQuest_SimonTrap(s_iSqSimonCalls, s_bSqSimonTrap, s_iSqSimonTraps, GetRandomInt(0, 99));
	s_iSqSimonTraps += s_bSqSimonTrap ? 1 : 0;
	s_iSqSimonAction = action;
	s_iSqSimonPhase = SQ_SIMON_OPEN;
	s_flSqSimonOpenedAt = GetGameTime();
	s_flSqSimonNext = s_flSqSimonOpenedAt + SQ_SIMON_WINDOW;
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bSqSimonDone[client] = false;
		if (s_bSqSimonIn[client])
		{
			EmitSoundToClient(client, SQ_SIMON_BEEP);
		}
	}
	char call[64];
	SideQuest_SimonCall(action, s_bSqSimonTrap, call, sizeof(call));
	LogMessage("Titan.TF says: call %d of %d%s: %s", s_iSqSimonCalls + 1, SQ_SIMON_CALLS, s_bSqSimonTrap ? ", a trap" : "", call);
}

/** The open call is over: whoever missed a real one is out. */
static void SideQuestSimon_Close()
{
	s_iSqSimonPhase = SQ_SIMON_READY;
	s_iSqSimonCalls++;
	s_flSqSimonNext = GetGameTime() + SideQuest_SimonBreak(s_iSqSimonAction);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!s_bSqSimonIn[client])
		{
			continue;
		}
		if (!SideQuest_SimonStays(s_bSqSimonTrap, s_bSqSimonDone[client]))
		{
			SideQuestSimon_Out(client, "Too late.");
		}
		else if (s_iSqSimonCalls < SQ_SIMON_CALLS)
		{
			PrintCenterText(client, "%s\n \nWait for the next call", s_bSqSimonTrap ? "That was a trap, well done!" : "Right!");
		}
	}
	LogMessage("Titan.TF says: call %d closed, %d of %d still in", s_iSqSimonCalls, SideQuestSimon_Standing(), s_iSqSimonJoined);
}

/** Every player who is still in followed every call: confetti, and the reward when the contract ends. */
static void SideQuestSimon_Won()
{
	bool horn = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!s_bSqSimonIn[client])
		{
			continue;
		}
		SideQuestKills_Credit(client);
		PrintCenterText(client, "You followed every call!");
		if (IsPlayerAlive(client))
		{
			float pos[3];
			GetClientAbsOrigin(client, pos);
			pos[2] += 40.0;
			Titan_CreateParticleAt(SQ_SIMON_CONFETTI, pos, 3.0);
			horn = true;
		}
	}
	if (horn)
	{
		EmitGameSoundToAll(SQ_SIMON_HORN);
	}
}

/** One tick: 1 somebody followed every call, -1 nobody is left, 0 it goes on. */
int SideQuestSimon_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bSqSimonIn[client] && !SideQuestSimon_Plays(client))
		{
			s_bSqSimonIn[client] = false; // went to spectate or AFK
		}
	}
	if (GetGameTime() >= s_flSqSimonNext)
	{
		if (s_iSqSimonPhase == SQ_SIMON_OPEN)
		{
			SideQuestSimon_Close();
		}
		else if (s_iSqSimonCalls < SQ_SIMON_CALLS)
		{
			SideQuestSimon_Open();
		}
	}
	int standing = SideQuestSimon_Standing();
	int result = SideQuest_SimonResult(standing, s_iSqSimonCalls, timeUp);
	if (result > 0)
	{
		SideQuestSimon_Won();
		FormatEx(why, whyLen, "%d of %d followed every call", standing, s_iSqSimonJoined);
		return 1;
	}
	if (result < 0)
	{
		strcopy(why, whyLen, "nobody followed every call");
		return -1;
	}
	char call[64] = "Get ready";
	if (s_iSqSimonPhase == SQ_SIMON_OPEN)
	{
		SideQuest_SimonCall(s_iSqSimonAction, s_bSqSimonTrap, call, sizeof(call));
	}
	SideQuestSimon_Show(call);
	if (s_iSqSimonPhase == SQ_SIMON_OPEN || s_iSqSimonCalls > 0)
	{
		FormatEx(status, maxlen, "%s\n \nCall %d of %d, %d still in", call,
			s_iSqSimonPhase == SQ_SIMON_OPEN ? s_iSqSimonCalls + 1 : s_iSqSimonCalls, SQ_SIMON_CALLS, standing);
	}
	else
	{
		FormatEx(status, maxlen, "%s\n \n%d are in", call, standing);
	}
	return 0;
}

/** The call in the middle of the screen, for everyone still in. Between two calls the result of the last one stays there. */
static void SideQuestSimon_Show(const char[] call)
{
	if (s_iSqSimonPhase == SQ_SIMON_READY && s_iSqSimonCalls > 0)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bSqSimonIn[client])
		{
			bool done = s_iSqSimonPhase == SQ_SIMON_OPEN && s_bSqSimonDone[client];
			PrintCenterText(client, "%s%s", call, done ? "\n \nRight!" : "");
		}
	}
}

/** A player's command (OnPlayerRunCmd): what they do now, and what that means for the open call. */
void SideQuestSimon_OnButtons(int client, int buttons)
{
	if (s_iSqSimonPhase == SQ_SIMON_OFF || !s_bSqSimonIn[client])
	{
		return;
	}
	int before = s_iSqSimonDid[client];
	if (!IsPlayerAlive(client))
	{
		s_iSqSimonDid[client] = SQ_SIMON_UNSEEN;
		return;
	}
	int melee = GetPlayerWeaponSlot(client, 2);
	int now = SideQuest_SimonActions(TF2_IsPlayerInCondition(client, TFCond_Taunting), (buttons & IN_DUCK) != 0,
		(buttons & IN_JUMP) != 0, melee != -1 && GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == melee);
	s_iSqSimonDid[client] = now;
	if (s_iSqSimonPhase != SQ_SIMON_OPEN || s_bSqSimonDone[client])
	{
		return;
	}
	switch (SideQuest_SimonMove(s_iSqSimonAction, s_bSqSimonTrap, before, now, GetGameTime() - s_flSqSimonOpenedAt))
	{
		case SQ_SIMON_FOLLOWED:
		{
			s_bSqSimonDone[client] = true;
		}
		case SQ_SIMON_FOOLED:
		{
			SideQuestSimon_Out(client, "Titan.TF did not say it.");
		}
	}
}

/** The real, paid game for staff and the item: the server's checks (SideQuest_MayStartPaid), then its own. */
static bool SideQuestSimon_MayStart(char[] why, int maxlen)
{
	return SideQuest_MayStartPaid(why, maxlen) && SideQuestSimon_CanStart(why, maxlen);
}

static bool SideQuestSimon_Start(char[] why, int maxlen)
{
	if (!SideQuestSimon_MayStart(why, maxlen))
	{
		return false;
	}
	g_bContractForced = false; // not a staff test: it pays
	return SideQuest_Begin(SQ_KIND_SIMON, SideQuest_NextTeam(), why, maxlen);
}

/** `sm_titansays`: staff start the game with its reward. */
public Action Command_TitanSays(int client, int args)
{
	char why[96];
	if (!SideQuestSimon_Start(why, sizeof(why)))
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Titan.TF says did not start: %s.", why);
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" started Titan.TF says (run %s)", client, g_sSqRunKey);
	ReplyToCommand(client, TITAN_TAG_PLAIN ... "Titan.TF says started.");
	return Plugin_Handled;
}

/** native bool TitanMissions_SimonCanStart(char[] why, int maxlen); */
public int Native_SimonCanStart(Handle plugin, int numParams)
{
	char why[96] = "";
	bool can = SideQuestSimon_MayStart(why, sizeof(why));
	SetNativeString(1, why, GetNativeCell(2));
	return can;
}

/** native bool TitanMissions_SimonStart(char[] why, int maxlen); the Simon Says item. */
public int Native_SimonStart(Handle plugin, int numParams)
{
	char why[96] = "";
	bool started = SideQuestSimon_Start(why, sizeof(why));
	SetNativeString(1, why, GetNativeCell(2));
	return started;
}
