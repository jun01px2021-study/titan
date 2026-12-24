// titan-cosmetics: one search over the lists of the cosmetics menus
// (titantf/titan#1915). The rules are those of titan/search.inc, but what the
// player typed is split into words once and not again for every row: the voice
// lines are more than 8 000 names. No row is copied. No game state in here:
// tests/test-titan-cosmetics-search.sp runs it.
//
//   CosSearch_Begin(typed)      then CosSearch_Add / CosSearch_AddList per list
//   CosSearch_Hits(hits)        the ids found, those from the start of a word first

/** Hits that are kept: more is no list to pick from. */
#define COS_SEARCH_MAX 60
/** Shortest word that can mean a group of rows ("sco" for Scout). */
#define COS_SEARCH_GROUP_MIN 3

static char s_sFindWord[TITAN_SEARCH_WORDS][TITAN_SEARCH_LEN];
static bool s_bFindSkip[TITAN_SEARCH_WORDS]; // the word named the group (CosSearch_In)
static int s_iFindWords;
static char s_sFindWhole[TITAN_SEARCH_LEN];
static int s_iFindFirst[COS_SEARCH_MAX];     // from the start of a word
static int s_iFindFirsts;
static int s_iFindInside[COS_SEARCH_MAX];    // somewhere in a word
static int s_iFindInsides;
static bool s_bFindFull;
static bool s_bFindMore;

/** Start a search for what the player typed. */
stock void CosSearch_Begin(const char[] typed)
{
	char parts[TITAN_SEARCH_WORDS][TITAN_SEARCH_LEN];
	int count = ExplodeString(typed, " ", parts, sizeof(parts), sizeof(parts[]));
	s_iFindWords = 0;
	for (int i = 0; i < count; i++)
	{
		TitanSearch_Plain(parts[i], s_sFindWord[s_iFindWords], sizeof(s_sFindWord[]));
		if (s_sFindWord[s_iFindWords][0] != '\0')
		{
			s_bFindSkip[s_iFindWords] = false;
			s_iFindWords++;
		}
	}
	TitanSearch_Plain(typed, s_sFindWhole, sizeof(s_sFindWhole));
	s_iFindFirsts = 0;
	s_iFindInsides = 0;
	s_bFindFull = false;
	s_bFindMore = false;
}

/** Where a plain word stands in `text`, as TitanSearch_FitOne: most letters are passed over at once. */
stock int CosSearch_FitWord(const char[] text, const char[] plain)
{
	int small = plain[0];
	int big = small >= 'a' && small <= 'z' ? small - 32 : small;
	int best = TitanFit_None;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if ((text[i] != small && text[i] != big) || !TitanSearch_StandsAt(text, i, plain))
		{
			continue;
		}
		if (i == 0 || !TitanSearch_Counts(text[i - 1]))
		{
			return TitanFit_Word;
		}
		best = TitanFit_Inside;
	}
	return best;
}

/** How well a row fits the search: what TitanSearch_Fit says. */
stock int CosSearch_Fit(const char[] text)
{
	int least = TitanFit_Word;
	int seen = 0;
	for (int i = 0; i < s_iFindWords; i++)
	{
		if (s_bFindSkip[i])
		{
			continue;
		}
		seen++;
		int fit = CosSearch_FitWord(text, s_sFindWord[i]);
		if (fit == TitanFit_None)
		{
			return TitanFit_None;
		}
		least = fit < least ? fit : least;
	}
	if (seen == 0)
	{
		return TitanFit_None;
	}
	if (least != TitanFit_Word && seen > 1 && seen == s_iFindWords
		&& CosSearch_FitWord(text, s_sFindWhole) == TitanFit_Word)
	{
		return TitanFit_Word; // "rocket launcher" in "RocketLauncher"
	}
	return least;
}

/**
 * The next rows are those of the group `name`: words that name the group need
 * not stand in them ("heavy sandwich" finds "sandwich" with the Heavy). True
 * when all that was typed is the group's name; its rows then need every word.
 */
stock bool CosSearch_In(const char[] name)
{
	int left = 0;
	for (int i = 0; i < s_iFindWords; i++)
	{
		s_bFindSkip[i] = strlen(s_sFindWord[i]) >= COS_SEARCH_GROUP_MIN
			&& CosSearch_FitWord(name, s_sFindWord[i]) == TitanFit_Word;
		left += s_bFindSkip[i] ? 0 : 1;
	}
	if (left > 0 || s_iFindWords == 0)
	{
		return false;
	}
	for (int i = 0; i < s_iFindWords; i++)
	{
		s_bFindSkip[i] = false;
	}
	return true;
}

/** Keep row `id` when `fit` is one. */
stock void CosSearch_Add(int id, int fit)
{
	if (fit == TitanFit_Word)
	{
		if (s_iFindFirsts < COS_SEARCH_MAX)
		{
			s_iFindFirst[s_iFindFirsts++] = id;
		}
		else
		{
			s_bFindFull = true;
		}
	}
	else if (fit == TitanFit_Inside)
	{
		if (s_iFindInsides < COS_SEARCH_MAX)
		{
			s_iFindInside[s_iFindInsides++] = id;
		}
		else
		{
			s_bFindMore = true;
		}
	}
}

/** Nothing that is still to come can be shown: stop looking. */
stock bool CosSearch_Full()
{
	return s_bFindFull;
}

/** Look at every name of a list; the id of the first one is `first`. */
stock void CosSearch_AddList(const char[][] names, int count, int first)
{
	for (int i = 0; i < count && !s_bFindFull; i++)
	{
		CosSearch_Add(first + i, CosSearch_Fit(names[i]));
	}
}

/** The ids found, best first; returns how many. */
stock int CosSearch_Hits(int hits[COS_SEARCH_MAX])
{
	int count = 0;
	for (int i = 0; i < s_iFindFirsts; i++)
	{
		hits[count++] = s_iFindFirst[i];
	}
	for (int i = 0; i < s_iFindInsides && count < COS_SEARCH_MAX; i++)
	{
		hits[count++] = s_iFindInside[i];
	}
	return count;
}

/** More rows fit than CosSearch_Hits gives. */
stock bool CosSearch_More()
{
	return s_bFindFull || s_bFindMore || s_iFindFirsts + s_iFindInsides > COS_SEARCH_MAX;
}
