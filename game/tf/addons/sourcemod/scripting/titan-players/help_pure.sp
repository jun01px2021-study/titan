// titan-players: the credit of the stat-multiplier mods (TF2x10, TF2x1000)
// shown once, under !help > "About x10" / "About x1000". The mods used to
// repeat it in chat every 5.5 minutes together with an ad for another
// community's Steam group (/x10group, /x1000group); both are gone (#923).
// Also the command pages of the !help menu (help_guide.sp, #1192).
// No game calls here, so tests/test-titan-players.sp can include it.

#define HELP_MOD_LEN 8
#define HELP_CREDIT_LEN 256

/** Each mod's `<mode>` tag and the cvar its plugin creates (tf2x10.sp, tf2x1000.sp). */
static const char g_sHelpModModes[][] = { "x1000", "x10" };
static const char g_sHelpModCvars[][] = { "tf2x1000_enabled", "tf2x10_enabled" };

/** Number of stat-multiplier mods with a credit. */
int Help_ModCount()
{
	return sizeof(g_sHelpModModes);
}

/** Mode tag and enable cvar of mod `index` (0 .. Help_ModCount() - 1). */
void Help_ModAt(int index, char[] mode, int modeLen, char[] cvar, int cvarLen)
{
	strcopy(mode, modeLen, g_sHelpModModes[index]);
	strcopy(cvar, cvarLen, g_sHelpModCvars[index]);
}

/**
 * The credit line of mod `mode` ("x10" or "x1000"), from the authors named
 * in the plugins' headers. False (and an empty line) for any other mode.
 */
bool Help_ModCredit(const char[] mode, char[] line, int maxlen)
{
	line[0] = '\0';
	if (!StrEqual(mode, "x10") && !StrEqual(mode, "x1000"))
	{
		return false;
	}
	Format(line, maxlen, "%s is the TF2%s mod: configs by UltiMario and Mr. Blue, plugin by Wliu, based on Isatis's and InvisGhost's code.", mode, mode);
	return true;
}

#define HELP_KEY_LEN 32
#define HELP_LABEL_LEN 64

/** The pages of the !help menu, in hub order (keys 1-7). */
#define HELP_SECTION_INTRO 0
#define HELP_SECTION_DISCORD 1
#define HELP_SECTION_KEY 2
#define HELP_SECTION_FUN 3
#define HELP_SECTION_SERVER 4
#define HELP_SECTION_PLUS 5
#define HELP_SECTION_ALL 6
#define HELP_SECTIONS 7

static const char g_sHelpSections[HELP_SECTIONS][] =
{
	"Introduction", "Discord", "Key Commands", "Fun Commands", "Server Commands", "Plus+ Commands", "Full Command List"
};

/**
 * The command entries of the !help pages, in menu order: the page each one
 * is on, what picking it does and its line. "cmd:<command>" runs the command
 * (it opens its own menu); "run:<command>" runs it and keeps the page on
 * screen (it answers in chat). The menu leaves out an entry whose command no
 * loaded plugin registers, so a server without a plugin shows no dead entry.
 * The Key Commands rows are also the "New players" table of
 * apps/fumadocs/content/docs/commands.mdx (scripts/game/help-keys.test.ts).
 */
static const int g_iHelpItemSection[] =
{
	HELP_SECTION_KEY, HELP_SECTION_KEY, HELP_SECTION_KEY, HELP_SECTION_KEY, HELP_SECTION_KEY, HELP_SECTION_KEY, HELP_SECTION_KEY,
	HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN,
	HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN, HELP_SECTION_FUN,
	HELP_SECTION_FUN,
	HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER,
	HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER, HELP_SECTION_SERVER,
	HELP_SECTION_PLUS, HELP_SECTION_PLUS, HELP_SECTION_PLUS, HELP_SECTION_PLUS, HELP_SECTION_PLUS, HELP_SECTION_PLUS, HELP_SECTION_PLUS
};

static const char g_sHelpItemActions[][] =
{
	// Key Commands
	"cmd:sm_hop", "cmd:sm_motd", "run:sm_rtv", "cmd:sm_nominate", "cmd:sm_settings", "cmd:sm_report", "run:sm_tp",
	// Fun Commands
	"cmd:sm_taunt", "cmd:sm_pose", "cmd:sm_skin", "cmd:sm_voice", "cmd:sm_pitch", "cmd:sm_pets", "cmd:sm_trail",
	"run:sm_robot", "run:sm_zombie", "run:sm_smug", "cmd:sm_buildinghats", "cmd:sm_footprints", "cmd:sm_glow", "cmd:sm_sheen",
	"cmd:sm_ks",
	// Server Commands
	"cmd:sm_loadout", "cmd:sm_shop", "cmd:sm_inv", "run:sm_search", "cmd:sm_chest", "cmd:sm_consumables",
	"run:sm_xp", "cmd:sm_levels", "cmd:sm_arcade", "cmd:sm_contracts", "cmd:sm_quests", "cmd:sm_missions",
	// Plus+ Commands
	"run:sm_tag", "run:sm_tcolor", "cmd:sm_ctrail", "cmd:sm_lost", "run:sm_resizeme", "cmd:sm_ragdoll", "cmd:sm_plus"
};

static const char g_sHelpItemLabels[][] =
{
	// Key Commands
	"!servers / !hop: Hop to another server", "!motd: Show the server message", "!rtv: Vote to change the map",
	"!nominate: Pick the next map", "!settings: Your settings", "!report: Report a bug", "!tp / !fp: Third / first person",
	// Fun Commands
	"!taunt: Taunt menu", "!pose: Freeze a taunt pose", "!skin: Change your model", "!voice: Voice line menu",
	"!pitch: Change your voice pitch", "!pets: Get a pet", "!trail: Pick a trail", "!robot: Become a robot",
	"!zombie: Zombie skin", "!smug: Smug dance", "!buildinghats: Hats on buildings", "!footprints: Footprint effects",
	"!glow: Glow outline", "!sheen: Weapon sheen", "!ks: Killstreak effect",
	// Server Commands
	"!loadout: Your loadout", "!shop: Item shop", "!inv: Your backpack", "!search: Search your backpack",
	"!chest: Open your chests", "!consumables: Your consumables", "!xp: Your rank and level",
	"!levels: Level rewards table", "!arcade: Casino and minigames", "!contracts: ConTracker", "!quests: Your contracts",
	"!missions: MvM missions",
	// Plus+ Commands
	"!tag: Custom chat tag", "!tcolor: Chat tag colour", "!ctrail: Custom trail", "!lost: Lost trails",
	"!resizeme: Resize yourself", "!ragdoll: How your kills fall", "!plus: Get Titan+"
};

/** Name of page `section` (0 .. HELP_SECTIONS - 1): "Key Commands". */
void Help_SectionName(int section, char[] name, int maxlen)
{
	strcopy(name, maxlen, g_sHelpSections[section]);
}

/** Number of command entries over all pages. */
int Help_ItemCount()
{
	return sizeof(g_sHelpItemActions);
}

/** Page, action ("cmd:sm_shop") and line of entry `index` (0 .. Help_ItemCount() - 1). */
int Help_ItemAt(int index, char[] action, int actionLen, char[] label, int labelLen)
{
	strcopy(action, actionLen, g_sHelpItemActions[index]);
	strcopy(label, labelLen, g_sHelpItemLabels[index]);
	return g_iHelpItemSection[index];
}

/** The console command of an entry's action: "cmd:sm_shop" is "sm_shop". */
void Help_ItemCommand(const char[] action, char[] command, int maxlen)
{
	int colon = FindCharInString(action, ':');
	strcopy(command, maxlen, action[colon + 1]);
}
