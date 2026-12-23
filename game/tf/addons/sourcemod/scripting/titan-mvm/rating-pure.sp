// titan-mvm: the pure parts of the mission rating (#1483): TF2's credit grades, the stars of a time
// and the texts for them. The website gives a finished mission its stars, grade and bonus XP; the
// limits here must be those of MVM_RATING.gradeFrom in packages/game-contract (mvm-rating.ts).
// Included by titan-mvm.sp and by tests/test-titan-mvm-rating.sp on its own, after times-pure.sp
// (Times_Clock). Needs <sourcemod>.

/** Star times of a mission: the slowest seconds that still get 5, 4, 3 and 2 stars. */
#define RATING_TIMES 4

/**
 * The grade for the credits picked up, with the limits of TF2's own end-of-wave screen
 * (RatingScoreUpdate in tf_hud_mann_vs_machine_status.cpp). False when nothing dropped.
 */
bool Rating_Grade(int acquired, int dropped, char[] out, int maxlen)
{
	static const char grades[][] = { "A+", "A", "B", "C", "D" };
	static const float from[] = { 1.0, 0.9, 0.8, 0.7, 0.6 };
	out[0] = '\0';
	if (dropped <= 0)
	{
		return false;
	}
	if (acquired > dropped)
	{
		acquired = dropped; // as TF2: more than what dropped never counts
	}
	float share = float(acquired) / float(dropped);
	for (int i = 0; i < sizeof(from); i++)
	{
		if (share >= from[i])
		{
			strcopy(out, maxlen, grades[i]);
			return true;
		}
	}
	strcopy(out, maxlen, "F");
	return true;
}

/** "A+, all of them picked up", "B, 85% picked up"; 99.9% is still 99%. */
void Rating_CreditText(int acquired, int dropped, char[] out, int maxlen)
{
	char grade[4];
	if (!Rating_Grade(acquired, dropped, grade, sizeof(grade)))
	{
		strcopy(out, maxlen, "none dropped");
		return;
	}
	if (acquired >= dropped)
	{
		FormatEx(out, maxlen, "%s, all of them picked up", grade);
		return;
	}
	FormatEx(out, maxlen, "%s, %d%% picked up", grade, RoundToFloor(float(acquired) * 100.0 / float(dropped)));
}

/** The stars of a time: any clear gets one. */
int Rating_Stars(int seconds, const int times[RATING_TIMES])
{
	for (int i = 0; i < RATING_TIMES; i++)
	{
		if (seconds <= times[i])
		{
			return 5 - i;
		}
	}
	return 1;
}

/** "5 stars until 36:00" for a run that is at `seconds`; "1 star" once every star time is over. */
void Rating_NextText(int seconds, const int times[RATING_TIMES], char[] out, int maxlen)
{
	int stars = Rating_Stars(seconds, times);
	if (stars == 1)
	{
		strcopy(out, maxlen, "1 star");
		return;
	}
	char clock[16];
	Times_Clock(times[5 - stars], clock, sizeof(clock));
	FormatEx(out, maxlen, "%d stars until %s", stars, clock);
}

/** "5 stars 36:00, 4 stars 45:00, 3 stars 54:00, 2 stars 1:12:00". */
void Rating_TimesText(const int times[RATING_TIMES], char[] out, int maxlen)
{
	out[0] = '\0';
	char clock[16];
	for (int i = 0; i < RATING_TIMES; i++)
	{
		Times_Clock(times[i], clock, sizeof(clock));
		Format(out, maxlen, "%s%s%d stars %s", out, i == 0 ? "" : ", ", 5 - i, clock);
	}
}

/**
 * What a player should know before a wave: "5 stars until 2:35, your best 2:50, best of all 2:31 by
 * Name". Seconds of 0 are not known; false when there is nothing to say.
 */
bool Rating_WaveText(int limit, int own, int best, const char[] holder, char[] out, int maxlen)
{
	char clock[16];
	out[0] = '\0';
	if (limit > 0)
	{
		Times_Clock(limit, clock, sizeof(clock));
		FormatEx(out, maxlen, "5 stars until %s", clock);
	}
	if (own > 0)
	{
		Times_Clock(own, clock, sizeof(clock));
		Format(out, maxlen, "%s%syour best %s", out, out[0] == '\0' ? "" : ", ", clock);
	}
	if (best > 0)
	{
		Times_Clock(best, clock, sizeof(clock));
		Format(out, maxlen, "%s%sbest of all %s%s%s", out, out[0] == '\0' ? "" : ", ", clock, holder[0] == '\0' ? "" : " by ", holder);
	}
	return out[0] != '\0';
}

/** "4 stars", "1 star". */
void Rating_StarText(int stars, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "%d star%s", stars, stars == 1 ? "" : "s");
}
