// titan-chat: shared state.

#define CHAT_AFK_TAG "AFK | " // titan-players/idle.sp AFK_PREFIX
#define CHAT_MAX_MESSAGE 256
#define CHAT_MAX_FORMATTED 512
#define CHAT_MAX_NAME 192
#define NAME_TAG_MAX 160 // a name tag with its colour codes (nametags.sp, #1139)

/** Chat prefix choices (legacy settings `leveltiers` / `iChatPrefix`): -1 off, 0 random, 1..25. */
#define CHAT_PREFIX_OFF -1
#define CHAT_PREFIX_RANDOM 0
#define CHAT_PREFIX_LEVEL_TIER 1
#define CHAT_PREFIX_MAX 25

/** Legacy colours (morecolors titan palette). */
#define C_DEFAULT "\x01"
#define C_WHITE "\x07FFFFFF"
#define C_GREY "\x07C8CBC2"
#define C_BLUE "\x074BDEFF"
#define C_GREEN "\x07CF7336"
#define C_GREEN2 "\x0764E765"
#define C_LIGHTYELLOW "\x07E0DA66"
#define C_YELLOW "\x07FFA600"
#define C_RED "\x07FF4040"
#define C_PINK "\x07EF4293"
#define C_TEAM_RED "\x07B8383B"
#define C_TEAM_BLU "\x075885A2"
#define C_SPONSOR "\x07F47FFF"
#define CHAT_TAG "\x01\x07C8CBC2titan.tf |\x07FFFFFF"
/** Birthday badge before the name: "Birthday" swept through the site's accent colours (amber, pink, violet, cyan). */
#define CHAT_BIRTHDAY_TAG "\x07F5B754Bi\x07F7559Art\x078A7CF8hd\x075EE3F2ay "

bool g_bApi;
// Seconds between two flush requests for in-game chat lines (say.sp).
#define CHAT_FLUSH_SECONDS 2.0
float g_fLastChatFlush;
Handle g_hChatFlush;
bool g_bBaseComm;

/** Per-player values the chat needs, cached from the snapshot on load/update (never read on a hot path). */
enum struct ChatCache
{
	bool loaded;
	int level;         // shown level (since the last rebirth)
	int rebirths;      // profile.rebirth.count: the R mark
	int season;        // season.level, 0 = none yet (TitanLevel_ReadSeason)
	int score;
	int rankGlobal;
	int rankNational;
	int dollars;       // whole wallet dollars, from the decimal text (#816)
	int gems;
	int kills;
	int assists;
	int deaths;
	int roundsWon;
	int robotKills;
	int robotAssists;
	int robotDeaths;
	int dodgeballSr;
	int dodgeballSpeed;
	bool spoiler;
	bool plus;
	bool birthday;     // profile.birthday: today is their birthday (their own time zone)
	// profile.chatIcons (adminbadge.sp, #1241): the staff and contributor icons as colour codes ("" = none)
	char staffIcon[48];
	char contributorIcon[48];
	// profile.adminBadge (adminbadge.sp, #1164): admin XP rank of staff ("" = none) and level (staff viewers only)
	char adminRank[16];
	char adminRankName[24];
	int adminLevel;
	char country[64];
	// profile.name / profile.username: the titan.tf display name and handle (@mentions find a player by either)
	char siteName[MAX_NAME_LENGTH];
	char username[MAX_NAME_LENGTH];
	char youtube[64];
	char twitch[64];
	char chatDye[16];
	char nameDyeRed[16];
	char nameDyeBlu[16];
	// Name tags (nametags.sp): `nametag` before the name, `nametagpost` after it.
	// The tag with its colour switches, and its words alone (#1139).
	char frontTag[NAME_TAG_MAX];
	char frontTagPlain[64];
	char frontTagColor[16];
	char backTag[NAME_TAG_MAX];
	char backTagPlain[64];
	char backTagColor[16];
	char customTag[64];
	char customTagColor[16];
	// text items (include/titan/item-effects.inc), "" when none may show
	char divider[16];
	char dividerColor[TITAN_FX_COLOR_LEN];
	char deadTag[48];
	char deadTagColor[TITAN_FX_COLOR_LEN];
	char specTag[48];
	char specTagColor[TITAN_FX_COLOR_LEN];
	// settings
	int prefix;
	bool shortPrefix;
	bool globalChat;
	bool hideChat;
	bool tips;
	bool botChat;
	bool bubbles;
	bool voiceChat;
}

ChatCache g_Cache[MAXPLAYERS + 1];

/** SteamID64 of the current startup sponsor of this server (bootstrap `sponsor.steamId`). */
char g_sSponsorSteamId[24];
