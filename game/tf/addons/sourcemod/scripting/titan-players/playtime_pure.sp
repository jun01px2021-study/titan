// titan-players: which mode an active second counts for, without game calls
// (titantf/titan#779, tested by tests/players-playtime.sp).

/** What `playtime:active:` says when the server runs no known mode. */
#define ACTIVE_NO_MODE "none"
/** x1000, x10 and vanilla play on the orange maps; not a mode of titan-modes. */
#define ACTIVE_ORANGE "orange"
/** Part of every orange map's name, "cp_orange_x3" as well as "workshop/cp_orange_x3.ugc1". */
#define ACTIVE_ORANGE_MAP "cp_orange_"

/**
 * The mode part of `playtime:active:<mode>:<class>`.
 *
 * A mode with rules of its own (MvM, Freak Fortress, Dodgeball) keeps its id on
 * every map. A stat mod or a season is no mode of its own, so there the map or
 * the server decides.
 *
 * @param mode     Id of the running mode of titan-modes, "" for none.
 * @param orange   An orange map, or a server that calls itself Orange.
 */
void Playtime_ActiveMode(const char[] mode, bool orange, char[] out, int maxlen)
{
	bool own = mode[0] != '\0' && !StrEqual(mode, "x1000") && !StrEqual(mode, "halloween") && !StrEqual(mode, "winter");
	if (!own && orange)
	{
		strcopy(out, maxlen, ACTIVE_ORANGE);
	}
	else if (mode[0] == '\0')
	{
		strcopy(out, maxlen, ACTIVE_NO_MODE);
	}
	else
	{
		strcopy(out, maxlen, mode);
	}
}

/** Is this an orange map? */
bool Playtime_IsOrangeMap(const char[] map)
{
	return StrContains(map, ACTIVE_ORANGE_MAP, false) != -1;
}
