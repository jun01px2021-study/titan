// titan-chat: the words staff swap in chat (titantf/titan#177). The rules come
// with the bootstrap (`chatReplace`, players-chat), so they stay while the API is
// down, and a change on titan.tf/admin/chat-replace is here within a few minutes.
// Say_FormatStyled runs them over every line it draws: public, team, `!gc` and the
// lines other servers print. The line the API stores, the anti-spam and the server
// console keep what the player typed. How a rule matches: replace-pure.sp.

enum struct ReplaceRule
{
	int mode;
	char pattern[REPLACE_PATTERN_SIZE];  // in small letters
	char replacement[REPLACE_TEXT_SIZE];
}

static ArrayList s_ReplaceRules;
static char s_sReplaceRev[33];

/** Read the rules of a new bootstrap; nothing to do when they are the ones we have. */
void Replace_Load()
{
	char rev[33];
	if (!TitanAPI_GetServerString("chatReplace.rev", rev, sizeof(rev)) || StrEqual(rev, s_sReplaceRev))
	{
		return;
	}
	if (s_ReplaceRules == null)
	{
		s_ReplaceRules = new ArrayList(sizeof(ReplaceRule));
	}
	s_ReplaceRules.Clear();
	char path[64], text[REPLACE_TEXT_SIZE];
	for (int i = 0; i < REPLACE_RULES_MAX; i++)
	{
		ReplaceRule rule;
		FormatEx(path, sizeof(path), "chatReplace.rules.%d.mode", i);
		if (!TitanAPI_GetServerString(path, text, sizeof(text)))
		{
			break;
		}
		rule.mode = Replace_Mode(text);
		FormatEx(path, sizeof(path), "chatReplace.rules.%d.pattern", i);
		TitanAPI_GetServerString(path, text, sizeof(text));
		Replace_Fold(text, rule.pattern, sizeof(ReplaceRule::pattern));
		FormatEx(path, sizeof(path), "chatReplace.rules.%d.replacement", i);
		TitanAPI_GetServerString(path, rule.replacement, sizeof(ReplaceRule::replacement));
		Chat_StripColorBytes(rule.replacement);
		if (rule.mode != -1 && rule.pattern[0] != '\0' && rule.replacement[0] != '\0')
		{
			s_ReplaceRules.PushArray(rule);
		}
	}
	strcopy(s_sReplaceRev, sizeof(s_sReplaceRev), rev);
	LogMessage("titan-chat: %d chat replacements loaded", s_ReplaceRules.Length);
}

/** Marks every `word` of the line, so no rule changes it. */
static void Replace_KeepWord(const char[] message, char[] kept, const char[] word, int mark)
{
	int len = strlen(word);
	int from = 0;
	int at;
	while ((at = StrContains(message[from], word, false)) != -1)
	{
		from += at + len;
		for (int i = from - len; i < from; i++)
		{
			kept[i] = mark;
		}
	}
}

/**
 * Runs every rule over a chat line (no colour bytes in it). The @names of players
 * here keep their text, and so does the word that hides a spoiler.
 */
void Replace_Apply(char[] message, int maxlen, bool spoiler)
{
	if (s_ReplaceRules == null || s_ReplaceRules.Length == 0)
	{
		return;
	}
	char line[REPLACE_LINE_SIZE], kept[REPLACE_LINE_SIZE];
	strcopy(line, sizeof(line), message);
	int marks = Mentions_Mark(line, kept);
	if (spoiler)
	{
		Replace_KeepWord(line, kept, "/spoiler", marks + 1);
		Replace_KeepWord(line, kept, "!spoiler", marks + 2);
	}
	bool changed = false;
	ReplaceRule rule;
	for (int i = 0; i < s_ReplaceRules.Length; i++)
	{
		s_ReplaceRules.GetArray(i, rule);
		changed = Replace_Rule(line, kept, rule.mode, rule.pattern, rule.replacement) || changed;
	}
	if (changed)
	{
		strcopy(message, maxlen, line);
	}
}
