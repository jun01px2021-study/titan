// Shared search of the titan in-game menus (titantf/titan#1914, #1915): what a
// player types after a command ("!loadout hat", "!shop rocket") against the
// names of a list. A search ignores case, spaces and signs, takes a part of a
// name, and every word may stand anywhere in it. A text may hold several names
// with a "|" between them ("Name Paint|color|dye"). No game state in here:
// tests/test-titan-search.sp runs it.
//
// A list with text: keep the rows with TitanSearch_Fit(name, typed) above
// TitanFit_None, those with TitanFit_Word first. None? Offer the names with the
// lowest TitanSearch_Closeness.
#if defined _titan_search_included
 #endinput
#endif
#define _titan_search_included

#include <sourcemod>

/** Letters and digits of a search that count. */
#define TITAN_SEARCH_LEN 48
/** Words of a search that are looked at one by one. */
#define TITAN_SEARCH_WORDS 6

/** How well a text fits a search. */
enum
{
	TitanFit_None = 0,
	TitanFit_Inside, // somewhere in a word: "hat" in "Chat Paint"
	TitanFit_Word    // from the start of a word: "paint" in "Chat Paint"
}

/** The byte counts in a comparison: a letter, a digit or a part of a non-English letter. */
stock bool TitanSearch_Counts(int c)
{
	return (c & 0x80) != 0 || IsCharAlpha(c) || IsCharNumeric(c);
}

/** A letter in small; other bytes as they are. */
stock int TitanSearch_Lower(int c)
{
	return c >= 'A' && c <= 'Z' ? c + 32 : c;
}

/** `text` in small letters without spaces and signs: "Name Tag (after name)" -> "nametagaftername". */
stock void TitanSearch_Plain(const char[] text, char[] out, int maxlen)
{
	int w = 0;
	for (int i = 0; text[i] != '\0' && w < maxlen - 1; i++)
	{
		if (TitanSearch_Counts(text[i]))
		{
			out[w++] = TitanSearch_Lower(text[i]);
		}
	}
	out[w] = '\0';
}

/** `plain` stands in `text` from byte `at` on, signs skipped; a "|" ends a name. */
stock bool TitanSearch_StandsAt(const char[] text, int at, const char[] plain)
{
	int p = 0;
	for (int i = at; plain[p] != '\0'; i++)
	{
		if (text[i] == '\0' || text[i] == '|')
		{
			return false;
		}
		if (!TitanSearch_Counts(text[i]))
		{
			continue;
		}
		if (TitanSearch_Lower(text[i]) != plain[p])
		{
			return false;
		}
		p++;
	}
	return true;
}

/** Where `plain` stands in `text`: at the start of a word, inside one, or nowhere. */
stock int TitanSearch_FitOne(const char[] text, const char[] plain)
{
	int best = TitanFit_None;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if (!TitanSearch_Counts(text[i]) || !TitanSearch_StandsAt(text, i, plain))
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

/**
 * How well `text` fits what the player typed: all of it in one piece
 * ("nametag" in "Name Tag"), or every word of it somewhere ("music spawn").
 */
stock int TitanSearch_Fit(const char[] text, const char[] typed)
{
	char plain[TITAN_SEARCH_LEN];
	TitanSearch_Plain(typed, plain, sizeof(plain));
	if (plain[0] == '\0')
	{
		return TitanFit_None;
	}
	int whole = TitanSearch_FitOne(text, plain);
	if (whole == TitanFit_Word)
	{
		return whole;
	}
	char words[TITAN_SEARCH_WORDS][TITAN_SEARCH_LEN];
	int count = ExplodeString(typed, " ", words, sizeof(words), sizeof(words[]));
	int least = TitanFit_Word;
	int seen = 0;
	for (int i = 0; i < count; i++)
	{
		TitanSearch_Plain(words[i], plain, sizeof(plain));
		if (plain[0] == '\0')
		{
			continue;
		}
		seen++;
		int fit = TitanSearch_FitOne(text, plain);
		least = fit < least ? fit : least;
	}
	return seen > 1 && least > whole ? least : whole;
}

/** What is typed is the whole name, not a part of it: "no" is "No!" and not "Nope". */
stock bool TitanSearch_Same(const char[] name, const char[] typed)
{
	char a[TITAN_SEARCH_LEN], b[TITAN_SEARCH_LEN];
	TitanSearch_Plain(name, a, sizeof(a));
	TitanSearch_Plain(typed, b, sizeof(b));
	return b[0] != '\0' && StrEqual(a, b);
}

/** What is typed without the "s" at its end ("hats" -> "hat"); false when there is none to take off. */
stock bool TitanSearch_Singular(char[] typed)
{
	int len = strlen(typed);
	if (len < 4 || TitanSearch_Lower(typed[len - 1]) != 's')
	{
		return false;
	}
	typed[len - 1] = '\0';
	return true;
}

/** Letters to change, add or leave out to make `a` into `b` (both plain). */
stock int TitanSearch_Distance(const char[] a, const char[] b)
{
	int row[TITAN_SEARCH_LEN + 1];
	int lenA = strlen(a), lenB = strlen(b);
	if (lenB > TITAN_SEARCH_LEN)
	{
		lenB = TITAN_SEARCH_LEN;
	}
	for (int j = 0; j <= lenB; j++)
	{
		row[j] = j;
	}
	for (int i = 1; i <= lenA; i++)
	{
		int corner = row[0];
		row[0] = i;
		for (int j = 1; j <= lenB; j++)
		{
			int cost = corner + (a[i - 1] == b[j - 1] ? 0 : 1);
			corner = row[j];
			if (row[j] + 1 < cost)
			{
				cost = row[j] + 1;
			}
			if (row[j - 1] + 1 < cost)
			{
				cost = row[j - 1] + 1;
			}
			row[j] = cost;
		}
	}
	return row[lenB];
}

/** How far a mistyped search is from the nearest name or word of `text` (lower is closer). */
stock int TitanSearch_Closeness(const char[] text, const char[] typed)
{
	char plain[TITAN_SEARCH_LEN], name[TITAN_SEARCH_LEN];
	TitanSearch_Plain(typed, plain, sizeof(plain));
	int best = TITAN_SEARCH_LEN;
	int start = 0; // of the name
	int word = 0;  // of the word in it
	int len = strlen(text);
	for (int i = 0; i <= len; i++)
	{
		bool nameEnds = text[i] == '\0' || text[i] == '|';
		if (!nameEnds && TitanSearch_Counts(text[i]))
		{
			continue;
		}
		for (int from = start;; from = word)
		{
			int bytes = i - from + 1;
			strcopy(name, bytes < sizeof(name) ? bytes : sizeof(name), text[from]);
			TitanSearch_Plain(name, name, sizeof(name));
			int distance = name[0] == '\0' ? TITAN_SEARCH_LEN : TitanSearch_Distance(plain, name);
			best = distance < best ? distance : best;
			if (from == word)
			{
				break;
			}
		}
		word = i + 1;
		if (nameEnds)
		{
			start = i + 1;
		}
	}
	return best;
}
