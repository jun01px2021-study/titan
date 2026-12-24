// titan-mvm: the pure parts of the records menu (#1913): the texts of its rows and how well a mission
// fits a search. Included by titan-mvm.sp and by tests/test-titan-mvm-records.sp on its own, after
// times-pure.sp and rating-pure.sp. The stars and the star times come from the website as they are:
// nothing here works them out. Needs <sourcemod>.

#include <titan/menu>
#include <titan/search>

/** A difficulty is one number: these bits, 0 for a normal game. */
#define RECORDS_X1000 1
#define RECORDS_EXTENDED 2
#define RECORDS_GROUPS 4

/** Bytes of a row: 32 letters of up to 4 bytes. */
#define RECORDS_ROW 132

/** Room for a time with its stars: "11:58:20.123 ★★★★★". */
#define RECORDS_TIME (TIMES_LEN + RATING_STARS_LEN)

stock int Records_Group(bool x1000, bool extended)
{
	return (x1000 ? RECORDS_X1000 : 0) | (extended ? RECORDS_EXTENDED : 0);
}

stock void Records_GroupName(int group, char[] out, int maxlen)
{
	static const char names[][] = { "Normal", "x1000", "Extended", "x1000, extended" };
	strcopy(out, maxlen, group >= 0 && group < sizeof(names) ? names[group] : names[0]);
}

/** The players of a team; 0 is every size. */
stock void Records_TeamName(int team, char[] out, int maxlen)
{
	if (team <= 0)
	{
		strcopy(out, maxlen, "Any team size");
	}
	else if (team == 1)
	{
		strcopy(out, maxlen, "Solo");
	}
	else
	{
		FormatEx(out, maxlen, "%d players", team);
	}
}

/** A time as times-pure.sp has it: the milliseconds, or the whole seconds when it was saved without them. */
stock int Records_Time(int ms, int seconds)
{
	return ms > 0 ? ms : Times_Whole(seconds);
}

/** "2:35.123 ★★★★", or the time alone when it was saved without stars. */
stock void Records_TimeText(int time, int stars, char[] out, int maxlen)
{
	char text[TIMES_LEN], drawn[RATING_STARS_LEN];
	Times_Text(time, text, sizeof(text));
	Rating_StarText(stars, drawn, sizeof(drawn));
	FormatEx(out, maxlen, "%s%s%s", text, drawn[0] == '\0' ? "" : " ", drawn);
}

/** "2:35.123 ★★★★ Name +2", cut to the width of a menu. */
stock void Records_RunRow(int time, int stars, const char[] who, char[] out, int maxlen)
{
	char text[RECORDS_TIME], row[RECORDS_TIME + RECORDS_ROW];
	Records_TimeText(time, stars, text, sizeof(text));
	FormatEx(row, sizeof(row), "%s %s", text, who);
	TitanMenu_Fit(out, maxlen, row);
}

/** Two of the four star times from place `from` on: "★★★★★ 12:30, ★★★★ 15:00". */
stock void Records_StarTimes(const int times[RATING_TIMES], int from, char[] out, int maxlen)
{
	char clock[TIMES_LEN], stars[RATING_STARS_LEN];
	out[0] = '\0';
	for (int i = from; i < from + 2 && i < RATING_TIMES; i++)
	{
		Times_Clock(times[i], clock, sizeof(clock));
		Rating_StarText(5 - i, stars, sizeof(stars));
		Format(out, maxlen, "%s%s%s %s", out, i == from ? "" : ", ", stars, clock);
	}
}

/**
 * "Wave 3: 2:35 3:10 4:00 5:20": the times for 5, 4, 3 and 2 stars. Those that do not fit the width
 * of a menu are left out whole, with ".." in their place: the wave's own page has them all.
 */
stock void Records_WaveTimes(int wave, const int times[RATING_TIMES], char[] out, int maxlen)
{
	char clock[TIMES_LEN];
	FormatEx(out, maxlen, "Wave %d:", wave);
	for (int i = 0; i < RATING_TIMES; i++)
	{
		Times_Clock(times[i], clock, sizeof(clock));
		int rest = i < RATING_TIMES - 1 ? 3 : 0; // room for " .."
		if (strlen(out) + 1 + strlen(clock) + rest > TITAN_MENU_WIDTH)
		{
			StrCat(out, maxlen, " ..");
			return;
		}
		Format(out, maxlen, "%s %s", out, clock);
	}
}

/** A name cut so that `rest` still fits on its line. */
stock void Records_Short(const char[] name, const char[] rest, char[] out, int maxlen)
{
	TitanMenu_Fit(out, maxlen, name, TITAN_MENU_WIDTH - strlen(rest));
}

/** A map without its "mvm_". */
stock void Records_MapName(const char[] map, char[] out, int maxlen)
{
	strcopy(out, maxlen, map[strncmp(map, "mvm_", 4, false) == 0 ? 4 : 0]);
}

/** "Name ★★★★", or "Name, map ★★★★" with a map. A long name is cut, the stars never are. */
stock void Records_MissionRow(const char[] name, const char[] map, int stars, char[] out, int maxlen)
{
	char text[RECORDS_ROW * 2], drawn[RATING_STARS_LEN];
	strcopy(text, sizeof(text), name);
	if (map[0] != '\0')
	{
		char plain[RECORDS_ROW];
		Records_MapName(map, plain, sizeof(plain));
		FormatEx(text, sizeof(text), "%s, %s", name, plain);
	}
	Rating_StarText(stars, drawn, sizeof(drawn));
	if (drawn[0] == '\0')
	{
		TitanMenu_Fit(out, maxlen, text);
		return;
	}
	TitanMenu_Fit(out, maxlen, text, TITAN_MENU_WIDTH - 1 - (stars > 5 ? 5 : stars));
	Format(out, maxlen, "%s %s", out, drawn);
}

/** How well a mission fits what a player typed (TitanFit_*): its name, its file and its map count. */
stock int Records_SearchFit(const char[] name, const char[] id, const char[] map, const char[] typed)
{
	char text[512];
	FormatEx(text, sizeof(text), "%s|%s|%s", name, id, map);
	return TitanSearch_Fit(text, typed);
}
