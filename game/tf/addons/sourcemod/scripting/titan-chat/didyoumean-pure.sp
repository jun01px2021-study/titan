// titan-chat: the rules of "Did you mean !ready?" (didyoumean.sp, #1959), without the server.
// Tested in tests/test-titan-chat-didyoumean.sp; the other names also in scripts/game/did-you-mean.test.ts.

#define DYM_WORD 25 // a word of up to 24 characters
#define DYM_WORD_MIN 2
#define DYM_NAME 32
#define DYM_DESC 160
#define DYM_NO_MATCH -1

// How good a match is: the tier first, then the distance inside it. Lower is better.
#define DYM_TIER_OTHER_NAME 0
#define DYM_TIER_CONTAINS 100
#define DYM_TIER_TYPO 200

/** One command a player may have meant. */
enum struct DymCommand
{
	char name[DYM_NAME]; // without "sm_"
	char desc[DYM_DESC];
	int used;            // how often players typed it, for ties
	int score;           // DymPure_Score
}

/** What the player sees for a word that matches something. */
enum DymAnswer
{
	DymAnswer_Nothing,
	DymAnswer_Menu,
	DymAnswer_Line, // a vote or a menu is open: one chat line instead
}

/** "<what players type> <the command>": names from other servers that spelling can't find. */
static const char DYM_OTHER_NAMES[][] = {
	"autoready ready",
	"readyup ready",
	"allready ready",
	"forceready ready",
	"rdy ready",
	"rockthevote rtv",
	"changemap rtv",
	"skipmap rtv",
	"wallet balance",
	"bag inventory",
	"stash inventory",
	"unbox chests",
	"crate chests",
	"crates chests",
	"killstreak ks",
	"killstreaks ks",
	"dj radio",
	"song radio",
	"songs radio",
	"sfx sounds",
	"ladder leaderboards",
	"vip plus",
	"donator plus",
	"options settings",
	"config settings",
	"preferences settings",
	"wiki help",
	"howto help",
	"tutorial help",
	"camera thirdperson",
	"dance taunts",
	"outfit loadout",
	"prestige rebirth",
	"dropgun dropweapon",
	"redeem promotions",
	"coupon promotions",
	"gamble casino",
	"roulette casino",
	"blackjack casino",
	"unstuck stuck",
	"speedup fastmode",
};

/** Player commands that are jokes on whoever types them: never offered. */
static const char DYM_HIDDEN[][] = { "adminmenu", "kickadmins" };

int DymPure_OtherNames()
{
	return sizeof(DYM_OTHER_NAMES);
}

/** Is `word` in the list as another name of `command`? */
bool DymPure_IsOtherName(const char[] word, const char[] command)
{
	char pair[DYM_WORD + DYM_NAME];
	FormatEx(pair, sizeof(pair), "%s %s", word, command);
	for (int i = 0; i < sizeof(DYM_OTHER_NAMES); i++)
	{
		if (StrEqual(DYM_OTHER_NAMES[i], pair))
		{
			return true;
		}
	}
	return false;
}

bool DymPure_IsHidden(const char[] command)
{
	for (int i = 0; i < sizeof(DYM_HIDDEN); i++)
	{
		if (StrEqual(DYM_HIDDEN[i], command))
		{
			return true;
		}
	}
	return false;
}

/**
 * Splits "!Word the rest" or "/Word the rest" into the word in lower case and the text after it.
 * False when it is no command word: "!!!", "!5", "!wow!" and every line without "!" or "/".
 */
bool DymPure_Split(const char[] line, char[] word, int maxword, char[] rest, int maxrest)
{
	if ((line[0] != '!' && line[0] != '/') || !IsCharAlpha(line[1]))
	{
		return false;
	}
	int len = 0;
	while (IsCharAlpha(line[len + 1]) || IsCharNumeric(line[len + 1]) || line[len + 1] == '_')
	{
		if (len >= maxword - 1)
		{
			return false;
		}
		word[len] = CharToLower(line[len + 1]);
		len++;
	}
	word[len] = '\0';
	if (len < DYM_WORD_MIN || (line[len + 1] != '\0' && line[len + 1] != ' '))
	{
		return false;
	}
	strcopy(rest, maxrest, line[len + 1]);
	TrimString(rest);
	return true;
}

static int DymPure_Min(int a, int b)
{
	return a < b ? a : b;
}

/** Letters to add, drop, change or swap with their neighbour to get from `a` to `b`. */
int DymPure_Distance(const char[] a, const char[] b)
{
	int lenA = DymPure_Min(strlen(a), DYM_NAME - 1), lenB = DymPure_Min(strlen(b), DYM_NAME - 1);
	int rows[DYM_NAME][DYM_NAME];
	for (int i = 0; i <= lenA; i++)
	{
		rows[i][0] = i;
	}
	for (int j = 0; j <= lenB; j++)
	{
		rows[0][j] = j;
	}
	for (int i = 1; i <= lenA; i++)
	{
		for (int j = 1; j <= lenB; j++)
		{
			int best = rows[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1);
			best = DymPure_Min(best, DymPure_Min(rows[i - 1][j], rows[i][j - 1]) + 1);
			if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
			{
				best = DymPure_Min(best, rows[i - 2][j - 2] + 1);
			}
			rows[i][j] = best;
		}
	}
	return rows[lenA][lenB];
}

/** Wrong letters allowed when the shorter of the two words has `length` letters. */
int DymPure_TypoLimit(int length)
{
	if (length < 3)
	{
		return 0;
	}
	if (length < 6)
	{
		return 1;
	}
	return length < 10 ? 2 : 3;
}

/**
 * How well `word` fits the command `name` (both lower case, without "sm_"), lower is better:
 * another name of it, then one inside the other, then a typo. DYM_NO_MATCH when it doesn't.
 */
int DymPure_Score(const char[] word, const char[] name)
{
	if (DymPure_IsOtherName(word, name))
	{
		return DYM_TIER_OTHER_NAME;
	}
	int a = strlen(word), b = strlen(name);
	int small = a < b ? a : b, large = a < b ? b : a;
	if (small < 3)
	{
		return DYM_NO_MATCH;
	}
	// The part both share must be a good part of the longer one: no "!everything" for !thing. Three
	// letters are easily inside a word by chance, so they count only at its start.
	int at = a < b ? StrContains(name, word) : StrContains(word, name);
	if (at != -1 && small * 3 >= large && (small > 3 || (at == 0 && large <= 6)))
	{
		return DYM_TIER_CONTAINS + large - small;
	}
	int limit = DymPure_TypoLimit(small);
	if (large - small > limit || (small == 3 && word[0] != name[0]))
	{
		return DYM_NO_MATCH;
	}
	int distance = DymPure_Distance(word, name);
	return distance > limit ? DYM_NO_MATCH : DYM_TIER_TYPO + distance;
}

/** Is `a` offered before `b`? Ties: the command players use most, then the alphabet. */
bool DymPure_Better(DymCommand a, DymCommand b)
{
	if (a.score != b.score)
	{
		return a.score < b.score;
	}
	if (a.used != b.used)
	{
		return a.used > b.used;
	}
	return strcmp(a.name, b.name) < 0;
}

/** Puts `command` in its place in `list` (best first, at most `max`). Names of one command share a description: only the best stays. */
void DymPure_Add(ArrayList list, DymCommand command, int max)
{
	DymCommand other;
	for (int i = 0; i < list.Length; i++)
	{
		list.GetArray(i, other);
		if (StrEqual(other.desc, command.desc))
		{
			if (!DymPure_Better(command, other))
			{
				return;
			}
			list.Erase(i);
			break;
		}
	}
	int at = 0;
	while (at < list.Length)
	{
		list.GetArray(at, other);
		if (DymPure_Better(command, other))
		{
			break;
		}
		at++;
	}
	if (at >= max)
	{
		return;
	}
	if (at == list.Length)
	{
		list.PushArray(command);
	}
	else
	{
		list.ShiftUp(at);
		list.SetArray(at, command);
	}
	if (list.Length > max)
	{
		list.Resize(max);
	}
}

/** The mode a description says its command is for, as a tag of tips_data.sp; "" for every mode. */
void DymPure_DescriptionMode(const char[] desc, char[] tag, int maxlength)
{
	strcopy(tag, maxlength, StrContains(desc, "Machine Attacks") != -1 ? "MA" : StrContains(desc, "MvM") != -1 ? "MVM" : "");
}

/** May this command be offered at all? `access`: this player may use it, which staff commands fail for players. */
bool DymPure_Allowed(const char[] name, const char[] desc, bool access, bool mode)
{
	return access && mode && desc[0] != '\0' && !DymPure_IsHidden(name);
}

/** What the player sees. `handled`: a plugin answers the word itself; `busy`: a vote or a menu is open. */
DymAnswer DymPure_Answer(bool handled, bool dismissed, float waited, float wait, int matches, bool busy)
{
	if (handled || dismissed || waited < wait || matches == 0)
	{
		return DymAnswer_Nothing;
	}
	return busy ? DymAnswer_Line : DymAnswer_Menu;
}

/** The description without its usage at the end (": sm_help [words]"). */
void DymPure_Describe(const char[] desc, char[] out, int maxlength)
{
	strcopy(out, maxlength, desc);
	int usage = StrContains(out, ": sm_");
	if (usage > 0)
	{
		out[usage] = '\0';
	}
}
