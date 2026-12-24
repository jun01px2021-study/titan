// titan-chat: private messages (#1967), the half without game calls: who and
// what is meant by the text after `!dm`, and how sure a match by name is.
// Included by tests/test-titan-chat-private.sp.

#define DM_NAME_LEN 64
#define DM_TEXT_LEN 256

enum DmFit
{
	DmFit_None = 0,
	/** Somewhere inside a word: the writer has to confirm it. */
	DmFit_Inside,
	/** At the start of a word of the name. */
	DmFit_Word,
	/** The whole name. */
	DmFit_Whole
}

static bool Dm_IsWordChar(int c)
{
	return c > 127 || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
}

/**
 * How `part` fits `name`. With `ends` the match also has to stop at the end of
 * a word, so "joe hi" is not found in "Joe Hill".
 */
DmFit Dm_Fit(const char[] name, const char[] part, bool ends = false)
{
	int len = strlen(part);
	if (len == 0 || name[0] == '\0')
	{
		return DmFit_None;
	}
	if (StrEqual(name, part, false))
	{
		return DmFit_Whole;
	}
	DmFit best = DmFit_None;
	for (int i = 0; name[i] != '\0'; i++)
	{
		if (strncmp(name[i], part, len, false) != 0 || (ends && Dm_IsWordChar(name[i + len])))
		{
			continue;
		}
		if (i == 0 || !Dm_IsWordChar(name[i - 1]))
		{
			return DmFit_Word;
		}
		best = DmFit_Inside;
	}
	return best;
}

/** `text` starts with the whole `name`: the position after it and its spaces, else -1. */
int Dm_AfterName(const char[] text, const char[] name)
{
	int len = strlen(name);
	if (len == 0 || strncmp(text, name, len, false) != 0 || (text[len] != '\0' && !IsCharSpace(text[len])))
	{
		return -1;
	}
	return Dm_SkipSpaces(text, len);
}

int Dm_SkipSpaces(const char[] text, int at)
{
	while (text[at] != '\0' && IsCharSpace(text[at]))
	{
		at++;
	}
	return at;
}

/**
 * A name in quotes at the start of `text` ("Big Joe" hi): copies it to `name`
 * and returns the position of the message. -1 when `text` starts without one.
 */
int Dm_QuotedName(const char[] text, char[] name, int maxlen)
{
	int quote = text[0];
	if (quote != '"' && quote != '\'')
	{
		return -1;
	}
	for (int i = 1; text[i] != '\0'; i++)
	{
		if (text[i] == quote && (text[i + 1] == '\0' || IsCharSpace(text[i + 1])))
		{
			if (i == 1)
			{
				return -1;
			}
			strcopy(name, i < maxlen ? i : maxlen, text[1]);
			TrimString(name);
			return Dm_SkipSpaces(text, i + 1);
		}
	}
	return -1;
}

/** Copies the first `words` words of `text` and returns the position after them, -1 when it has fewer. */
int Dm_FirstWords(const char[] text, int words, char[] out, int maxlen)
{
	int i = 0;
	int end = 0;
	for (int n = 0; n < words; n++)
	{
		i = Dm_SkipSpaces(text, i);
		if (text[i] == '\0')
		{
			return -1;
		}
		while (text[i] != '\0' && !IsCharSpace(text[i]))
		{
			i++;
		}
		end = i;
	}
	strcopy(out, end + 1 < maxlen ? end + 1 : maxlen, text);
	return Dm_SkipSpaces(text, end);
}

/** The request never left this server, so the message cannot have been stored. */
bool Dm_NeverLeft(int status, const char[] error)
{
	return status == 0 && (StrEqual(error, "offline") || StrEqual(error, "no body")
		|| StrContains(error, "connect to", false) != -1 || StrContains(error, "resolve", false) != -1);
}
