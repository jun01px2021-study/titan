// titan-api: where a class's own loadout pick is in the flat snapshot (#2024).
// Pure path rules, checked in tests/test-titan-api.sp; the reads and the class
// of each player are in class_picks.sp.

#define CLASSPICKS_SLOTS "loadout.slots."
#define CLASSPICKS_CLASSES "loadout.classes."
/** TF2 class ids 1 to 9, as m_iClass. */
#define CLASSPICKS_LAST_CLASS 9

/**
 * "loadout.slots.<slot>[.<field>]" as the class's own pick:
 * `own` = "loadout.classes.<class>.<slot>[.<field>]" and `mark` = the key that
 * is only there when the class has a pick of its own in that slot (its name,
 * empty when the class wears nothing there). False for any other path.
 */
stock bool ClassPicks_Path(const char[] path, int classType, char[] own, int ownLen, char[] mark, int markLen)
{
	int start = strlen(CLASSPICKS_SLOTS);
	if (classType < 1 || classType > CLASSPICKS_LAST_CLASS || strncmp(path, CLASSPICKS_SLOTS, start) != 0
		|| path[start] == '\0' || path[start] == '.')
	{
		return false;
	}
	FormatEx(own, ownLen, "%s%d.%s", CLASSPICKS_CLASSES, classType, path[start]);
	char slot[64];
	strcopy(slot, sizeof(slot), path[start]);
	int dot = FindCharInString(slot, '.');
	if (dot != -1)
	{
		slot[dot] = '\0';
	}
	FormatEx(mark, markLen, "%s%d.%s.name", CLASSPICKS_CLASSES, classType, slot);
	return true;
}

/** The value is part of a class's own pick. */
stock bool ClassPicks_IsPick(const char[] path)
{
	return strncmp(path, CLASSPICKS_CLASSES, strlen(CLASSPICKS_CLASSES)) == 0;
}
