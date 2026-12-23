// A filter's game modes against the server's: the legacy name rules, one place
// for titan-law, titan-challenges and titan-modes. Included by <titan/law>.
#if defined _titan_law_gamemode_included
 #endinput
#endif
#define _titan_law_gamemode_included

/**
 * One gamemode rule against the server type, with the legacy `Law_CheckLocal`
 * markers: `*` anywhere means "contains" (`*mvm*` matches "MvM x1000"), `#`
 * (legacy case-sensitive marker) is ignored; otherwise the names must be equal
 * (any case). A bare `*` matches every gamemode. A gamemode of several names
 * ("MvM x1000|MvM", from titan-modes) matches when one of them does.
 */
stock bool Law_GamemodeRuleMatches(const char[] rule, const char[] gamemode)
{
	char match[LAW_NAME_LEN];
	strcopy(match, sizeof(match), rule);
	ReplaceString(match, sizeof(match), "#", "");
	bool contains = ReplaceString(match, sizeof(match), "*", "") > 0;
	TrimString(match);
	if (match[0] == '\0')
	{
		return contains;
	}
	char name[LAW_NAME_LEN];
	int pos = 0;
	while (pos != -1)
	{
		int next = SplitString(gamemode[pos], "|", name, sizeof(name));
		if (next == -1)
		{
			strcopy(name, sizeof(name), gamemode[pos]);
		}
		pos = next == -1 ? -1 : pos + next;
		if (contains ? StrContains(name, match, false) != -1 : StrEqual(name, match, false))
		{
			return true;
		}
	}
	return false;
}

/** Does any rule of a "|a|b|" list match `gamemode`? */
stock bool Law_GamemodeListMatches(const char[] list, const char[] gamemode)
{
	char rule[LAW_NAME_LEN];
	int pos = 0;
	while (pos != -1)
	{
		int next = SplitString(list[pos], "|", rule, sizeof(rule));
		if (next == -1)
		{
			strcopy(rule, sizeof(rule), list[pos]);
		}
		pos = next == -1 ? -1 : pos + next;
		if (rule[0] != '\0' && Law_GamemodeRuleMatches(rule, gamemode))
		{
			return true;
		}
	}
	return false;
}

/** The filter's `gamemodes` (any / none) against the server type (`sm_servertype`). */
stock bool Law_GamemodeSetMatches(LawNameSet set, const char[] gamemode)
{
	if (set.anyCount > 0 && !Law_GamemodeListMatches(set.any, gamemode))
	{
		return false;
	}
	return set.noneCount == 0 || !Law_GamemodeListMatches(set.none, gamemode);
}
