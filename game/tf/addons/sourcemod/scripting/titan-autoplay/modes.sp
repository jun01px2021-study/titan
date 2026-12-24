// titan-autoplay: the list of modes the bot can play, with one server setting
// per mode. Every one is off until a server turns it on, and none of them does
// anything while titan_autoplay_enabled is 0.
//
// A mode that is not in the list has no behaviour yet (#1417 has the plan per
// mode): nobody is played for there, and the arena modes keep moving AFK players
// to spectator (titan-players/arena_afk.sp).
//
// The id is the name of the mode's file in configs/titan/modes, "" for a map
// without a mode. The setting is titan_autoplay_mode_<id> with "_" for "-"
// (scripts/game/autoplay-modes.test.ts).

#define MODES_MAX 24

/** The running mode for the log: its id, "normal" without one, "unknown" without titan-modes. */
char g_sMode[64] = "unknown";

static char s_sModeId[MODES_MAX][32];
static ConVar s_cvMode[MODES_MAX];
static int s_iModes;
static int s_iMode = -1; // the running mode in the list, -1 = not in it

void Modes_Init()
{
	// The bot as it is: objective, fight, class work; robots, bomb and cash in MvM.
	Modes_Add("", CreateConVar("titan_autoplay_mode_normal", "0",
		"AFK autoplay on normal maps: KOTH, payload, CP, CTF (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("x1000", CreateConVar("titan_autoplay_mode_x1000", "0",
		"AFK autoplay in x1000 (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("mvm", CreateConVar("titan_autoplay_mode_mvm", "0",
		"AFK autoplay in MvM (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("mann-vs-mann", CreateConVar("titan_autoplay_mode_mann_vs_mann", "0",
		"AFK autoplay in Mann vs Mann (0 off, 1 on)", _, true, 0.0, true, 1.0));
	// The same bot; the mode's own goals and weapons are not done yet.
	Modes_Add("attack-on-teufort", CreateConVar("titan_autoplay_mode_attack_on_teufort", "0",
		"AFK autoplay in Attack on Teufort, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("class-wars", CreateConVar("titan_autoplay_mode_class_wars", "0",
		"AFK autoplay in Class Wars, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("deathmatch", CreateConVar("titan_autoplay_mode_deathmatch", "0",
		"AFK autoplay in Deathmatch, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("glass-attack", CreateConVar("titan_autoplay_mode_glass_attack", "0",
		"AFK autoplay in Glass Attack, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("gungame", CreateConVar("titan_autoplay_mode_gungame", "0",
		"AFK autoplay in Gun Game, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("halloween", CreateConVar("titan_autoplay_mode_halloween", "0",
		"AFK autoplay in Halloween, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("huntsman-hell", CreateConVar("titan_autoplay_mode_huntsman_hell", "0",
		"AFK autoplay in Huntsman Hell, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("machine-attacks", CreateConVar("titan_autoplay_mode_machine_attacks", "0",
		"AFK autoplay in Machine Attacks, with the bot of MvM (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("mobster-vip", CreateConVar("titan_autoplay_mode_mobster_vip", "0",
		"AFK autoplay in Mobster VIP, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("mw2", CreateConVar("titan_autoplay_mode_mw2", "0",
		"AFK autoplay in MW2, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("player-destruction", CreateConVar("titan_autoplay_mode_player_destruction", "0",
		"AFK autoplay in Player Destruction, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("randomizer", CreateConVar("titan_autoplay_mode_randomizer", "0",
		"AFK autoplay in Randomizer, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("stop-that-tank", CreateConVar("titan_autoplay_mode_stop_that_tank", "0",
		"AFK autoplay in Stop That Tank, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("tfgo", CreateConVar("titan_autoplay_mode_tfgo", "0",
		"AFK autoplay in TF:GO, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("uberupgrades", CreateConVar("titan_autoplay_mode_uberupgrades", "0",
		"AFK autoplay in Uberupgrades, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
	Modes_Add("winter", CreateConVar("titan_autoplay_mode_winter", "0",
		"AFK autoplay in Winter, with the bot of normal maps (0 off, 1 on)", _, true, 0.0, true, 1.0));
}

static void Modes_Add(const char[] id, ConVar setting)
{
	strcopy(s_sModeId[s_iModes], sizeof(s_sModeId[]), id);
	s_cvMode[s_iModes] = setting;
	s_iModes++;
}

/** Asks titan-modes which mode runs. Without titan-modes no mode is known, so nothing is on. */
void Modes_Read()
{
	s_iMode = -1;
	strcopy(g_sMode, sizeof(g_sMode), "unknown");
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") != FeatureStatus_Available)
	{
		return;
	}
	char id[64];
	TitanMode_GetId(id, sizeof(id));
	strcopy(g_sMode, sizeof(g_sMode), id[0] != '\0' ? id : "normal");
	for (int i = 0; i < s_iModes; i++)
	{
		if (StrEqual(id, s_sModeId[i]))
		{
			s_iMode = i;
			return;
		}
	}
}

/** Is the running mode in the list and its setting on? Read every time, so a change works at once. */
bool Modes_IsOn()
{
	return s_iMode != -1 && s_cvMode[s_iMode].BoolValue;
}
