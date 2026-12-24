// titan-seasonal: the days when every map of every server has Twilight, included before
// themes_choose.sp, which asks here.
//
// Christmas week (titantf/titan#1917) from 24 December 00:00 UTC, with heavy snow around
// each player (weather.sp). An admin's choice for the map goes before it, and a weather
// an admin sets too; everything saved and the Weather Machines wait. On MvM maps the fog is that of
// snow, and flakes fall only as titan_christmas_week_mvm_snow says: a full wave fills the
// drawing list of the players' games already (titantf/titan#1453).
//
// New Year (titantf/titan#1768) takes over on 31 December 09:00 UTC without a gap, before
// every other choice, until its last show is over. Then each map has its own theme again.

static ConVar s_cvNight;
static ConVar s_cvWeek;
static ConVar s_cvWeekMvm;

static const int s_iWeekFog[3] = { 147, 160, 189 }; // Twilight's fog with snow in it

void ThemeDate_Init()
{
	s_cvNight = CreateConVar("titan_newyear_night", "1", "The theme Twilight on every map at New Year, before every other choice, from an hour before the first midnight in the world until the last show is over (1 = on)", _, true, 0.0, true, 1.0);
	s_cvNight.AddChangeHook(ConVar_ThemeDate);
	s_cvWeek = CreateConVar("titan_christmas_week", "1", "The theme Twilight with heavy snow on every map from 24 December until New Year; only an admin's choice for the map goes before it (1 = on)", _, true, 0.0, true, 1.0);
	s_cvWeek.AddChangeHook(ConVar_ThemeDate);
	s_cvWeekMvm = CreateConVar("titan_christmas_week_mvm_snow", "0", "Snowflakes around each player on MvM maps in Christmas week: 0 = only the fog of snow, 1 = light, 2 = normal, 3 = heavy", _, true, 0.0, true, 3.0);
	s_cvWeekMvm.AddChangeHook(ConVar_ThemeDate);
}

public void ConVar_ThemeDate(ConVar convar, const char[] oldValue, const char[] newValue)
{
	ThemeChoose_Apply(false);
	Weather_Refresh();
}

/** What every server has now because of the date. */
ThemeDate ThemeDate_Now()
{
	return Theme_DateAt(GetTime(), s_cvNight.BoolValue, s_cvWeek.BoolValue);
}

/** How much snow Christmas week has on this map (THEME_AIR_MOST = heavy). */
int ThemeDate_Snow()
{
	return Theme_WeekSnow(Seasonal_IsMvM(), s_cvWeekMvm.IntValue);
}

/** This map shows Christmas week without flakes: its fog has the colour of snow instead. */
bool ThemeDate_SnowFog(int color[3])
{
	color = s_iWeekFog;
	return ThemeChoose_Christmas() && ThemeDate_Snow() == 0;
}

/** "New Year is on until <time>" or the same for Christmas week, with `before` in front of it; empty on other days. */
ThemeDate ThemeDate_Text(char[] text, int maxlen, const char[] before)
{
	text[0] = '\0';
	ThemeDate date = ThemeDate_Now();
	if (date != ThemeDate_None)
	{
		int from, until;
		char last[32];
		ThemeDate_Window(date, from, until);
		NY_FormatUtc(until, last, sizeof(last));
		Format(text, maxlen, "%s%s is on until %s", before, date == ThemeDate_NewYear ? "New Year" : "Christmas week", last);
	}
	return date;
}

static void ThemeDate_Window(ThemeDate date, int &from, int &until)
{
	if (date == ThemeDate_NewYear)
	{
		Theme_NightWindow(GetTime(), from, until);
		return;
	}
	Theme_WeekWindow(GetTime(), from, until);
}

/** For the log at a map start: when the two of them are, and whether they may come. */
void ThemeDate_Plan(char[] text, int maxlen)
{
	int from, until;
	char first[32], turn[32], last[32];
	ThemeDate_Window(ThemeDate_Christmas, from, until);
	NY_FormatUtc(from, first, sizeof(first));
	ThemeDate_Window(ThemeDate_NewYear, from, until);
	NY_FormatUtc(from, turn, sizeof(turn));
	NY_FormatUtc(until, last, sizeof(last));
	Format(text, maxlen, "Christmas week's Twilight and snow on every map is %s, from %s to %s; New Year's Twilight on every map is %s, from %s to %s",
		s_cvWeek.BoolValue ? "on" : "off", first, turn, s_cvNight.BoolValue ? "on" : "off", turn, last);
}

/** The log when one of them begins or ends while a map is running. */
void ThemeDate_LogTurn(ThemeDate was, ThemeDate date)
{
	static const char names[][] = { "", "Christmas week's Twilight and snow", "New Year's Twilight" };
	if (was != ThemeDate_None)
	{
		LogMessage("Theme: %s %s on this map", names[was], "is over");
	}
	if (date != ThemeDate_None)
	{
		LogMessage("Theme: %s %s on this map", names[date], "begins");
	}
}
