// titan-contracts: shared state, constants and helpers (legacy titan/contract/variable.sp, stock.sp).

#define CONTRACT_TASKS_MAX 10
/** Contracts one player can hold here (#1858); how many they may take is the API's setting. */
#define CONTRACT_HELD_MAX 8
/** Index in g_Tasks[client] of task %2 of held contract %1. */
#define TASK(%1,%2) ((%1) * CONTRACT_TASKS_MAX + (%2))
#define CONTRACT_STATUS_ACTIVE 0
#define CONTRACT_STATUS_COMPLETE 1
#define CONTRACT_STATUS_TURNING_IN 2

// Fees shown before confirming (contract CONTRACT_FEES; the server charges).
#define CONTRACT_ABANDON_RATE 0.001
#define CONTRACT_ABANDON_OVERDUE 150.0
#define CONTRACT_OVERDUE_CHARGE 15.0
#define CONTRACT_CHARGE_SCALE 0.1

#define CONTRACT_OFFERS_CACHE 30
/** Served locally while this young (titan-api freshSeconds): no round trip. */
#define CONTRACT_OFFERS_FRESH 15
/** A request older than this is taken as lost: ask again (#41). */
#define CONTRACT_REQUEST_TIMEOUT 40.0
/** accept / cancel / turn in: a second press inside this window waits for the first result. */
#define CONTRACT_ACTION_TIMEOUT 65.0

// Offer views drawn from the offers memory (offers_list.sp, #41); perf log names in s_ViewNames there.
#define CONTRACT_VIEW_NONE 0
#define CONTRACT_VIEW_MAIN 1
#define CONTRACT_VIEW_AUTHORS 2
#define CONTRACT_VIEW_LIST 3
#define CONTRACT_VIEW_DETAIL 4
#define CONTRACT_VIEW_SEARCH 5
/** Of the menus with pages: also one call for each row that is drawn (Contracts_PageRow). */
#define CONTRACT_MENU_ACTIONS (MENU_ACTIONS_DEFAULT | MenuAction_DisplayItem)

#define SND_CYOA_OPEN "ui/cyoa_map_open.wav"
#define SND_CYOA_CLOSE "ui/cyoa_map_close.wav"
#define SND_CYOA_ACTIVATE "ui/cyoa_node_activate.wav"
#define SND_QUEST_ALERT "ui/quest_alert.wav"
#define SND_TICK "ui/quest_status_tick_novice.wav"
#define SND_DECODE "ui/quest_turn_in_decode.wav"
#define SND_ACCEPTED "ui/quest_turn_in_accepted.wav"
#define SND_ACCEPTED_HALLOWEEN "ui/quest_turn_in_accepted_halloween.wav"
#define SND_CANCEL "ui/quest_decode_accepted.wav"
#define SND_CANCEL_HALLOWEEN "ui/quest_decode_halloween.wav"
#define SND_COMPLETE_NOVICE "ui/quest_status_tick_novice_complete.wav"
#define SND_COMPLETE_ADVANCED "ui/quest_status_tick_advanced_complete.wav"
#define SND_COMPLETE_EXPERT "ui/quest_status_tick_expert_complete.wav"
#define SND_COMPLETE_HALLOWEEN "ui/quest_status_tick_complete_halloween.wav"
/** Longest contract accept sound path (game-contract ContractAcceptSoundSchema: 120). */
#define CONTRACT_SOUND_MAX 128
/** Titan content folder (titan-server content.sp): loose files the clients download. */
#define CONTRACT_CONTENT_DIR "custom/titan-defaults/"

/** One contract a player holds (snapshot `contracts.list`). */
enum struct ContractState
{
	bool active;          // false once it was turned in or dropped, until the new section is here
	bool fresh;           // it came with the last reload
	char runId[32];
	char contractId[32];
	char name[96];
	char description[192];
	char author[64];
	char category[16];    // "job", "class" or "side" (side: solo daily extra, no author shown)
	int level;
	bool scoreMode;
	int goal;
	int score;
	int status;
	int acceptedAt;
	int deadline;
	int timeLimit;
	int taskCount;
	bool completing;
}

/** One task of a held contract. */
enum struct ContractTask
{
	char id[32];
	char key[80];          // "contract:<runId>:<taskId>"
	char name[128];       // objective in the site's words (label or rule sentence, #981)
	char module[48];
	int goal;              // tasks: points to reach; score: CP per hit
	int progress;
	bool local;
	bool bonus;            // the contract is done without it (#1003)
	int bonusCents;        // credits this bonus pays (#1795), 0 = none
	int filter;            // index into g_hFilters[client], -1 = none
	int classMask;         // classes it counts for (bit 1 << TFClassType), 0 = any
	TitanObjectiveState st;
}

bool g_bApi;
bool g_bHud;

ContractState g_Contract[MAXPLAYERS + 1][CONTRACT_HELD_MAX];
/** Loaded entries of g_Contract[client], the inactive ones too. */
int g_iHeld[MAXPLAYERS + 1];
ContractTask g_Tasks[MAXPLAYERS + 1][CONTRACT_HELD_MAX * CONTRACT_TASKS_MAX];
/** The compiled filters of all held contracts of a player. */
ArrayList g_hFilters[MAXPLAYERS + 1];

/** Scratch compiled filter (too big for the stack). */
LawCompiledFilter g_Scratch;

char g_sGamemode[128];   // titan-modes: "servertype|mode name"
float g_fRoundStart;

// navigation (legacy g_sJobs_CurrentAuthor, g_jJobDetails)
char g_sAuthor[MAXPLAYERS + 1][64];
char g_sDetailContract[MAXPLAYERS + 1][32];
/** The offer list shows side contracts (Daily page) instead of one market author (#1269). */
bool g_bSideList[MAXPLAYERS + 1];
/** First row of the page the player is on, per CONTRACT_VIEW_*: Back and a redraw go there (#1915). */
int g_iFirst[MAXPLAYERS + 1][CONTRACT_VIEW_SEARCH + 1];

// #41: the offer view on screen (redrawn when a background answer changes it),
// the view a player waits for while nothing is in memory yet, and the press
// time of an accept / cancel / turn in still waiting for its result.
Menu g_hShown[MAXPLAYERS + 1];
int g_iShown[MAXPLAYERS + 1];
int g_iWaiting[MAXPLAYERS + 1];
float g_fWaitingAt[MAXPLAYERS + 1];
float g_fActionAt[MAXPLAYERS + 1];
/** The run that action is about ("" for an accept), and whether it is a turn in. */
char g_sActionRun[MAXPLAYERS + 1][32];
bool g_bActionTurnIn[MAXPLAYERS + 1];

// #328: accept voice lines of the contracts seen (offers, accept results), kept
// across maps. Value: true = playable this map (precached; a Titan content file
// is in the download table, which only the map start can promise).
StringMap g_hAcceptSounds;

void Globals_Init()
{
	Objective_ServerType(g_sGamemode, sizeof(g_sGamemode));
	g_fRoundStart = GetGameTime();
}

void Globals_OnMapStart()
{
	static const char sounds[][] = {
		SND_CYOA_OPEN, SND_CYOA_CLOSE, SND_CYOA_ACTIVATE, SND_QUEST_ALERT, SND_TICK, SND_DECODE,
		SND_ACCEPTED, SND_ACCEPTED_HALLOWEEN, SND_CANCEL, SND_CANCEL_HALLOWEEN, SND_COMPLETE_NOVICE,
		SND_COMPLETE_ADVANCED, SND_COMPLETE_EXPERT, SND_COMPLETE_HALLOWEEN
	};
	for (int i = 0; i < sizeof(sounds); i++)
	{
		PrecacheSound(sounds[i]);
	}
	Contracts_PrepareAcceptSounds();
	g_fRoundStart = GetGameTime();
}

/** A contract accept sound from the API (#328), checked again: a path under sound/. */
static bool Contracts_SoundPathOk(const char[] path)
{
	int len = strlen(path);
	return len > 4 && len < CONTRACT_SOUND_MAX && path[0] != '/' && path[0] != '\\'
		&& StrContains(path, "..") == -1
		&& (StrEqual(path[len - 4], ".wav", false) || StrEqual(path[len - 4], ".mp3", false));
}

/**
 * Precache one accept sound. A stock sound (in the game's VPKs) plays at once;
 * a Titan content file goes in the download table, so it is playable only when
 * this runs at map start (players joined earlier would not have it).
 */
static bool Contracts_PrepareSound(const char[] path, bool mapStart)
{
	char file[PLATFORM_MAX_PATH], onDisk[PLATFORM_MAX_PATH];
	FormatEx(file, sizeof(file), "sound/%s", path);
	FormatEx(onDisk, sizeof(onDisk), "%s%s", CONTRACT_CONTENT_DIR, file);
	bool custom = FileExists(file) || FileExists(onDisk);
	if (custom ? !mapStart : !FileExists(file, true))
	{
		return false;
	}
	if (custom)
	{
		AddFileToDownloadsTable(file);
	}
	PrecacheSound(path, true);
	return true;
}

/** Map start: every accept sound seen so far is precached and, if custom, downloaded. */
static void Contracts_PrepareAcceptSounds()
{
	if (g_hAcceptSounds == null)
	{
		return;
	}
	StringMapSnapshot snap = g_hAcceptSounds.Snapshot();
	char path[CONTRACT_SOUND_MAX];
	for (int i = 0; i < snap.Length; i++)
	{
		snap.GetKey(i, path, sizeof(path));
		g_hAcceptSounds.SetValue(path, Contracts_PrepareSound(path, true));
	}
	delete snap;
}

/** The contract's own voice line (#328) when it can play, else the generic accept sound. */
void Contracts_PlayAcceptSound(int client, const char[] sound)
{
	if (sound[0] != '\0' && Contracts_LearnAcceptSound(sound))
	{
		EmitSoundToClient(client, sound);
		return;
	}
	for (int i = 0; i < 3; i++)
	{
		EmitSoundToClient(client, SND_CYOA_ACTIVATE);
	}
}

/** Remember a contract's accept sound (#328); true when it can play now. */
bool Contracts_LearnAcceptSound(const char[] path)
{
	if (!Contracts_SoundPathOk(path))
	{
		return false;
	}
	if (g_hAcceptSounds == null)
	{
		g_hAcceptSounds = new StringMap();
	}
	bool ready;
	if (g_hAcceptSounds.GetValue(path, ready))
	{
		return ready;
	}
	ready = Contracts_PrepareSound(path, false);
	g_hAcceptSounds.SetValue(path, ready);
	return ready;
}

/**
 * The server type is final only after the configs ran: titan-server.cfg sets
 * it, then the per-map configs (titan-mapconfigs) may override it. OnMapStart
 * still sees the previous map's value, so read it here and follow every later
 * change; tasks are re-checked against the new gamemode.
 */
void Globals_OnConfigsExecuted()
{
	static bool hooked = false;
	ConVar cv = FindConVar("sm_servertype");
	if (cv != null && !hooked)
	{
		cv.AddChangeHook(Globals_OnServerTypeChanged);
		hooked = true;
	}
	Globals_RefreshGamemode();
}

public void Globals_OnServerTypeChanged(ConVar cv, const char[] oldValue, const char[] newValue)
{
	Globals_RefreshGamemode();
}

/** titan-modes found out which game mode runs (it can be later than the cvar). */
public void TitanMode_OnChanged(const char[] id, const char[] gamemode)
{
	Globals_RefreshGamemode();
}

void Globals_RefreshGamemode()
{
	char before[sizeof(g_sGamemode)];
	strcopy(before, sizeof(before), g_sGamemode);
	Objective_ServerType(g_sGamemode, sizeof(g_sGamemode));
	if (StrEqual(before, g_sGamemode))
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bApi && Contracts_IsHuman(client) && TitanAPI_IsPlayerLoaded(client))
		{
			Cache_Load(client);
		}
	}
}

void Globals_ResetClient(int client)
{
	g_sAuthor[client][0] = '\0';
	g_sDetailContract[client][0] = '\0';
	g_bSideList[client] = false;
	Contracts_ResetPages(client);
	g_hShown[client] = null; // the menu's own End deletes it
	g_iShown[client] = CONTRACT_VIEW_NONE;
	g_iWaiting[client] = CONTRACT_VIEW_NONE;
	g_fWaitingAt[client] = 0.0;
	g_fActionAt[client] = 0.0;
	g_sActionRun[client][0] = '\0';
	g_bActionTurnIn[client] = false;
}

/** Every menu starts on page 1 again. */
void Contracts_ResetPages(int client)
{
	for (int view = 0; view < sizeof(g_iFirst[]); view++)
	{
		g_iFirst[client][view] = 0;
	}
}

/** MenuAction_DisplayItem: a row outside the known page is drawn, so the player turned to its page. */
void Contracts_PageRow(int client, int view, int row)
{
	if (row < g_iFirst[client][view] || row >= g_iFirst[client][view] + TITAN_MENU_PAGE_ITEMS)
	{
		g_iFirst[client][view] = row;
	}
}

/** Where `menu` opens: the page the player was on, or the last one of a list that got shorter. */
int Contracts_FirstRow(int client, int view, Menu menu)
{
	int last = menu.ItemCount - 1;
	int first = g_iFirst[client][view];
	if (last < 0 || first <= last)
	{
		return last < 0 ? 0 : first;
	}
	return last / TITAN_MENU_PAGE_ITEMS * TITAN_MENU_PAGE_ITEMS;
}

/** True while an accept / cancel / turn in of this player waits for its result. */
bool Contracts_ActionBusy(int client)
{
	return g_fActionAt[client] > 0.0 && GetEngineTime() - g_fActionAt[client] < CONTRACT_ACTION_TIMEOUT;
}

/** An accept (`runId` empty), cancel or turn in was sent and waits for its result. */
void Contracts_ActionStart(int client, const char[] runId = "", bool turnIn = false)
{
	g_fActionAt[client] = GetEngineTime();
	strcopy(g_sActionRun[client], sizeof(g_sActionRun[]), runId);
	g_bActionTurnIn[client] = turnIn;
}

/** Log an action's wait (press → result) and free the player for the next one. */
void Contracts_ActionDone(int client, const char[] command)
{
	if (g_fActionAt[client] > 0.0)
	{
		TitanPerf_Log(command, "api", g_fActionAt[client]);
	}
	g_fActionAt[client] = 0.0;
}

bool Contracts_IsHuman(int client)
{
	return client > 0 && client <= MaxClients && IsClientInGame(client) && !IsFakeClient(client);
}

bool Contracts_Setting(int client, const char[] key, bool fallback = true)
{
	int value = fallback ? 1 : 0;
	if (g_bApi)
	{
		TitanAPI_GetSetting(client, key, value);
	}
	return value != 0;
}

int Contracts_Now()
{
	return g_bApi ? TitanAPI_Now() : GetTime();
}

/** The completion sound of a contract of `level`. */
void Contracts_PlayComplete(int client, int level)
{
	if (Objective_IsHalloween())
	{
		EmitSoundToClient(client, SND_COMPLETE_HALLOWEEN);
	}
	else if (level >= 1 && level <= 5)
	{
		EmitSoundToClient(client, level <= 2 ? SND_COMPLETE_NOVICE : (level <= 4 ? SND_COMPLETE_ADVANCED : SND_COMPLETE_EXPERT));
	}
}

/** Contract multiplier (1 + 0.1 × level). */
float Contracts_LevelScale(int level)
{
	return 1.0 + CONTRACT_CHARGE_SCALE * float(level);
}

/** Abandon fee estimate in cents (the server computes the real one). */
int Contracts_AbandonFee(int client, int n)
{
	int secondsLeft = g_Contract[client][n].deadline - Contracts_Now();
	float dollars = secondsLeft < 0
		? CONTRACT_ABANDON_OVERDUE * Contracts_LevelScale(g_Contract[client][n].level)
		: float(secondsLeft) * CONTRACT_ABANDON_RATE * Contracts_LevelScale(g_Contract[client][n].level);
	return RoundFloat(dollars * 100.0);
}

int Contracts_Credits(int client)
{
	int cents = 0;
	if (g_bApi)
	{
		TitanAPI_GetInt(client, "wallet.credits", cents);
	}
	return cents;
}

/** Task progress including unflushed counters. */
int Contracts_TaskCurrent(int client, int n, int i)
{
	int task = TASK(n, i);
	int pending = g_bApi ? TitanAPI_GetPendingCounter(client, g_Tasks[client][task].key) : 0;
	int current = g_Tasks[client][task].progress + pending;
	return current > g_Tasks[client][task].goal ? g_Tasks[client][task].goal : current;
}

/**
 * Credits of the bonuses that contract `n`, done here, can still earn (#1795):
 * they count until the turn in or the deadline, as on the server.
 */
int Contracts_BonusOpen(int client, int n)
{
	if (!g_Contract[client][n].active || g_Contract[client][n].scoreMode)
	{
		return 0;
	}
	if (g_Contract[client][n].status != CONTRACT_STATUS_COMPLETE
		&& (g_Contract[client][n].status != CONTRACT_STATUS_ACTIVE || !g_Contract[client][n].completing))
	{
		return 0;
	}
	int cents = 0;
	for (int i = 0; i < g_Contract[client][n].taskCount; i++)
	{
		if (g_Tasks[client][TASK(n, i)].bonusCents > 0 && Contracts_TaskCurrent(client, n, i) < g_Tasks[client][TASK(n, i)].goal)
		{
			cents += g_Tasks[client][TASK(n, i)].bonusCents;
		}
	}
	return cents > 0 && Contracts_Now() <= g_Contract[client][n].deadline ? cents / 100 : 0;
}

/** Score including unflushed hits (each hit is worth the task CP). */
int Contracts_ScoreCurrent(int client, int n)
{
	int score = g_Contract[client][n].score;
	if (g_bApi)
	{
		for (int i = 0; i < g_Contract[client][n].taskCount; i++)
		{
			score += TitanAPI_GetPendingCounter(client, g_Tasks[client][TASK(n, i)].key) * g_Tasks[client][TASK(n, i)].goal;
		}
	}
	return score > g_Contract[client][n].goal ? g_Contract[client][n].goal : score;
}
