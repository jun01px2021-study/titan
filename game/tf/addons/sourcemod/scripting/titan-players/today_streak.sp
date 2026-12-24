// titan-players: the battle streak lines of the !today menu (#151): days in a
// row with enough play and kills on our servers. The API counts the days, pays
// the gems and returns `battleStreak {activeMinutes, days, doneToday, gems,
// kills, maxGems, minKills, minMinutes}` in GET /players/:id/today.

/** Appends the battle streak and what today still needs (absent on older APIs). */
void Today_StreakLines(JSONObject feed, char[] text, int maxlen)
{
	JSONObject streak = feed != null && feed.HasKey("battleStreak") ? view_as<JSONObject>(feed.Get("battleStreak")) : null;
	if (streak == null)
	{
		return;
	}
	int days = streak.GetInt("days");
	if (streak.GetBool("doneToday"))
	{
		Format(text, maxlen, "%s\nBattle streak: day %d, done today\nMiss a day: back to day 1", text, days);
		delete streak;
		return;
	}
	if (days > 0)
	{
		Format(text, maxlen, "%s\nBattle streak: day %d, play today", text, days);
	}
	else
	{
		Format(text, maxlen, "%s\nBattle streak: not started", text);
	}
	int minMinutes = streak.GetInt("minMinutes");
	int minKills = streak.GetInt("minKills");
	int minutes = streak.GetInt("activeMinutes");
	int kills = streak.GetInt("kills");
	// Never past the goal: "20/20 min, 4/10 kills: 20 gems".
	Format(text, maxlen, "%s\n%d/%d min, %d/%d kills: %d gems", text,
		minutes < minMinutes ? minutes : minMinutes, minMinutes,
		kills < minKills ? kills : minKills, minKills, streak.GetInt("gems"));
	delete streak;
}
