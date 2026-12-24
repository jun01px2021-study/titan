/**
 * Instant Achievement + Strange Farming
 *
 * One plugin from two:
 *  - [TF2] Instant Achievement Mod 1.4.8.9 by Kuroiwa and WOLFA22 (hlmod.net resource 1015)
 *  - Strange Lvlr 1.2.7 by Mitchell (github.com/MitchDizzle/Strange-Lvlr)
 *
 * Commands:
 *   sm_giveall    Unlocks all achievements for the player who runs it.
 *   sm_giveitems  Unlocks the item achievements for the player who runs it.
 *   Both must be typed twice within 15 seconds: unlocked achievements cannot be locked again.
 *   sm_strangehud Shows or hides the rank and kills of the strange weapon in hand (strange_hud.sp).
 *   sm_farmshop   Farm perks for gems, free with Titan+ (farm_shop.sp, farm_menu.sp, farm_perks.sp).
 *   sm_farmspot   The perk Teleport: to the targets (farm_spot.sp).
 * Our own Steam account stands as a target when no AFK player does (farm_target.sp).
 *
 * Cvars (the only two):
 *   sm_mod_enabled  1 = on, 0 = off (both the commands and the idle teleport).
 *   sm_mod_flag     Admin flag the commands need, such as "a". Empty = everyone.
 *
 * Config: addons/sourcemod/configs/strange_config.txt, the keys of Strange Lvlr's
 * strange_lvlr_config.txt. An AFK player is sent to the opposing team's spawn.
 *
 * Only for the idle server (titan-server's `titan_idle 1`, game/server/IDLE-SERVER.md): on any
 * other server it does nothing, and setup.sh installs it only with TITAN_IDLE=1. Who is AFK is
 * the shared state of titan-players (include/titan/afk.inc), the respawn after a death is
 * titan-server's (titan-server/idle.sp), and no kill pays anything there (include/titan/nopay.inc).
 *
 * Fixed from Strange Lvlr 1.2.7:
 *  - The idle check only ever looked at bots ("Ignore Bots" on and the client a bot),
 *    so real players were never marked idle. Bots are never idle now.
 *  - A player who came back from idling stayed frozen: movement is now given back.
 *  - "Idle Colors 2" was read into the same slot as "Idle Colors 1".
 *  - A player who is unlocking achievements (frozen for about 10 seconds) is not marked idle.
 */

#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/number>
#include <titan/common/tag>

#undef REQUIRE_PLUGIN
#undef REQUIRE_EXTENSIONS
#include <tf2attributes> // the strange counts of a player's own weapon
#include <titan/api>     // the setting strangeHud
#define TITAN_AFK_WATCH // TitanAfk_OnChanged in achievement_strange/idle.sp
#include <titan/afk>
#include <titan/autoplay>
#include <titan/common/chat>
#include <titan/events/farm>
#include <titan/farmtarget>
#include <titan/idle_farm>
#include <titan/menu>

#define PLUGIN_VERSION "1.2.0"
#define CONFIG_PATH    "configs/strange_config.txt"
#define PREFIX         TITAN_TAG

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

#define ACHIEVEMENT_START 1
#define ACHIEVEMENT_END   3000
#define BATCH_SIZE        100
#define BATCH_DELAY       0.1
// Passes over each group. PROGRESS_COUNT finishes a progress achievement in one; the others are
// for a client that did not have its new class yet when the first pass arrived.
#define REPEAT_COUNT      3
// The client reads the count as a signed short: 65535 arrives as -1 and adds only 1.
#define PROGRESS_COUNT    32767
#define CONFIRM_WINDOW    15.0

// Achievement id ranges, one step each. The class is set before a class's range is sent.
int g_Steps[][2] = {
	{1, 100},     // General
	{1000, 1099}, // Scout
	{1100, 1199}, // Sniper
	{1200, 1299}, // Soldier
	{1300, 1399}, // Demoman
	{1400, 1499}, // Medic
	{1500, 1599}, // Heavy
	{1600, 1699}, // Pyro
	{1700, 1799}, // Spy
	{1800, 1899}, // Engineer
	{1900, 1999}, // Halloween
	{2000, 2099}, // Replay
	{2100, 2199}, // Christmas
	{2200, 2299}, // Foundry
	{2300, 2399}, // MvM
	{2400, 2499}  // Doomsday
};

TFClassType g_RequiredClass[] = {
	TFClass_Unknown, TFClass_Scout, TFClass_Sniper, TFClass_Soldier, TFClass_DemoMan,
	TFClass_Medic, TFClass_Heavy, TFClass_Pyro, TFClass_Spy, TFClass_Engineer,
	TFClass_Unknown, TFClass_Unknown, TFClass_Unknown, TFClass_Unknown, TFClass_Unknown, TFClass_Unknown
};

char g_StepNames[][] = {
	"General", "Scout", "Sniper", "Soldier", "Demoman",
	"Medic", "Heavy", "Pyro", "Spy", "Engineer",
	"Halloween", "Replay", "Christmas", "Foundry", "MvM", "Doomsday"
};

enum PendingCommand {
	Pending_None = 0,
	Pending_GiveAll,
	Pending_GiveItems
};

int g_Step[MAXPLAYERS + 1];
int g_CurrentBatch[MAXPLAYERS + 1];
int g_RepeatIteration[MAXPLAYERS + 1];
PendingCommand g_Pending[MAXPLAYERS + 1];
float g_PendingTime[MAXPLAYERS + 1];
TFClassType g_OldClass[MAXPLAYERS + 1]; // the class to give back after sm_giveall

// ---------------------------------------------------------------------------
// Strange farming (idle teleport)
// ---------------------------------------------------------------------------

#define IDLE_DisableMovement       (1 << 0)
#define IDLE_RemoveWeapons         (1 << 1)
#define IDLE_KillPlayerOnIdle      (1 << 2)
#define IDLE_RespawnPlayerOnReturn (1 << 3)
#define IDLE_ColorIdlePlayer       (1 << 4)
#define IDLE_NearDeath             (1 << 5)

int g_IdleConfig;
float g_SpawnPoints[2][3];       // [0] = RED spawn (team 2), [1] = BLU spawn (team 3)
int g_IdleColors[2][4];          // [0] = colour of an idle RED player, [1] = of an idle BLU player
bool g_IsIdle[MAXPLAYERS + 1];   // stands in the opposing spawn, or will from the next spawn

// ---------------------------------------------------------------------------

Handle g_HudSync;
ConVar g_cvEnabled;
ConVar g_cvFlag;

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int err_max)
{
	char game[32];
	GetGameFolderName(game, sizeof(game));
	if (!StrEqual(game, "tf")) {
		strcopy(error, err_max, "This plugin works only in Team Fortress 2.");
		return APLRes_Failure;
	}
	FarmPerks_Natives();
	__pl_titan_farmtarget_SetNTVOptional();
	return APLRes_Success;
}

public Plugin myinfo = {
	name = "Instant Achievement + Strange Farming",
	author = "Kuroiwa, WOLFA22, Mitchell",
	description = "Idle server: !giveall and !giveitems unlock achievements for the player who runs them; AFK players are sent to the opposing spawn. A display shows the rank and kills of a strange weapon. !farmshop has farm perks.",
	version = PLUGIN_VERSION,
	url = ""
};

public void OnPluginStart()
{
	g_cvEnabled = CreateConVar("sm_mod_enabled", "1", "1 = on, 0 = off (commands and idle teleport).", _, true, 0.0, true, 1.0);
	g_cvFlag = CreateConVar("sm_mod_flag", "", "Admin flag needed for sm_giveall and sm_giveitems (for example \"a\"). Empty = everyone.");
	g_cvEnabled.AddChangeHook(OnEnabledChanged);

	RegConsoleCmd("sm_giveall", Command_GiveAll, "Unlocks all achievements for you.");
	RegConsoleCmd("sm_giveitems", Command_GiveItems, "Unlocks the item achievements for you.");

	HookEvent("player_spawn", Event_Spawn);
	HookEvent("player_death", Event_DeathPre, EventHookMode_Pre);

	g_HudSync = CreateHudSynchronizer();
	for (int i = 1; i <= MaxClients; i++) {
		ResetClient(i);
	}
	StrangeHud_Init();
	FarmShop_Init();
	FarmPerks_Init();
	FarmTarget_Init();
}

public void OnPluginEnd()
{
	FarmPerks_End();
}

public void OnMapStart()
{
	for (int t = 0; t < 2; t++) {
		for (int k = 0; k < 3; k++) {
			g_SpawnPoints[t][k] = 0.0;
		}
	}
	LoadConfig(); // after clearing, so a spawn location in the config wins
	for (int i = 1; i <= MaxClients; i++) {
		// The unlock timers stop with the map (TIMER_FLAG_NO_MAPCHANGE).
		ResetClient(i);
	}
}

// After server.cfg, which sets titan_idle.
public void OnConfigsExecuted()
{
	if (!IsIdleServer()) {
		LogMessage("Achievements and strange farming: off, this is not the idle server (titan_idle)");
		return;
	}
	LogMessage("Achievements and strange farming: %s (idle server, %d passes, idle settings %d)",
		g_cvEnabled.BoolValue ? "on" : "off (sm_mod_enabled)", REPEAT_COUNT, g_IdleConfig);
	StrangeHud_Start();
	FarmPerks_Start();
	FarmTarget_Start();
	// Loaded in the middle of a map: the players who are AFK already.
	for (int i = 1; i <= MaxClients; i++) {
		StartIdle(i);
	}
}

// titan-server's cvar. Read each time: titan-server can load after this plugin.
bool IsIdleServer()
{
	static ConVar idle;
	if (idle == null) {
		idle = FindConVar("titan_idle");
	}
	return idle != null && idle.BoolValue;
}

bool IsOn()
{
	return g_cvEnabled.BoolValue && IsIdleServer();
}

public void OnClientPutInServer(int client)
{
	ResetClient(client);
	StrangeHud_Join(client);
	FarmPerks_Join(client);
}

void ResetClient(int client)
{
	g_Step[client] = -1;
	g_CurrentBatch[client] = 0;
	g_RepeatIteration[client] = 0;
	g_Pending[client] = Pending_None;
	g_PendingTime[client] = 0.0;
	g_OldClass[client] = TFClass_Unknown;
	g_IsIdle[client] = false;
}

public void OnEnabledChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	for (int i = 1; i <= MaxClients; i++) {
		if (convar.BoolValue) {
			StartIdle(i);
		} else if (g_IsIdle[i] && IsClientInGame(i)) {
			ReturnFromIdle(i); // turned off: back to normal play
		}
	}
}

bool IsUnlocking(int client)
{
	return g_CurrentBatch[client] > 0 || g_Step[client] != -1;
}

#include "achievement_strange/achievements.sp"
#include "achievement_strange/idle.sp"
#include "achievement_strange/strange_hud.sp"
#include "achievement_strange/farm_perks.sp"
#include "achievement_strange/farm_shop.sp"
#include "achievement_strange/farm_menu.sp"
#include "achievement_strange/farm_top.sp"
#include "achievement_strange/farm_spot.sp"
#include "achievement_strange/farm_target.sp"
