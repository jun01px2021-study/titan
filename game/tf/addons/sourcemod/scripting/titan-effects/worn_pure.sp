// titan-effects: the rules of worn.sp that need no player and no string table
// (tests/test-titan-effects.sp).

/** A file nobody here has had equipped for this long is no longer offered. */
#define WORN_DAYS 14

/**
 * The folders of the items other players see or hear (DEFAULT_FOLDERS of
 * scripts/game/content-defaults.ts). Dispenser (22), round-end (24), spawn (78)
 * and upgrade station music (81) stay optional: those files are big. The AFK
 * sprites are always on the default list. Mention sounds (107) are heard by their
 * owner only, but a short one a creator made has no other way to them (#2013).
 */
static const char s_sWornFolders[][] =
{
	"materials/Titan2/Content/Items/emote/",
	"materials/Titan2/Content/Items/trail/",
	"sound/Titan2.1/Content/Items/6/",
	"sound/Titan2.1/Content/Items/7/",
	"sound/Titan2.1/Content/Items/8/",
	"sound/Titan2.1/Content/Items/9/",
	"sound/Titan2.1/Content/Items/15/",
	"sound/Titan2.1/Content/Items/107/",
};

/** Only a plain path in an item folder: never a file of the game itself ("sound/vo/...") or "..". */
bool WornPure_IsItemFile(const char[] path)
{
	int len = strlen(path);
	for (int i = 0; i < len; i++)
	{
		int c = path[i];
		if (!(IsCharAlpha(c) || IsCharNumeric(c) || c == '_' || c == '-' || c == '/' || c == '.'))
		{
			return false;
		}
	}
	if (StrContains(path, "..") != -1)
	{
		return false;
	}
	for (int i = 0; i < sizeof(s_sWornFolders); i++)
	{
		if (strncmp(path, s_sWornFolders[i], strlen(s_sWornFolders[i])) == 0)
		{
			return true;
		}
	}
	return false;
}

/** The texture of a sprite material: the same name with ".vtf". False when it is no ".vmt". */
bool WornPure_Texture(const char[] material, char[] texture, int maxlen)
{
	int dot = strlen(material) - 4;
	if (dot < 1 || !StrEqual(material[dot], ".vmt"))
	{
		return false;
	}
	strcopy(texture, maxlen, material);
	ReplaceString(texture, maxlen, ".vmt", ".vtf");
	return true;
}

/** True when `at` (unix time) is too long ago. */
bool WornPure_IsOld(int at, int now)
{
	return now - at > WORN_DAYS * 86400;
}

/** One line "<unix time> <path>" of the data file; false for a line to leave out. */
bool WornPure_Parse(const char[] line, int now, int &at, char[] path, int maxlen)
{
	int space = FindCharInString(line, ' ');
	if (space < 1)
	{
		return false;
	}
	at = StringToInt(line);
	if (at > now)
	{
		at = now; // written while the clock was wrong
	}
	strcopy(path, maxlen, line[space + 1]);
	return !WornPure_IsOld(at, now) && WornPure_IsItemFile(path);
}
