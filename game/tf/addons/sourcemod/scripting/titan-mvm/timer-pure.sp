// titan-mvm: the texts of the run timer (#1653), with no game state: the clock in the center panel
// and the records in the right panel. Included by titan-mvm.sp and by
// tests/test-titan-mvm-timer.sp on its own, after times-pure.sp (Times_Clock) and rating-pure.sp
// (RATING_TIMES, Rating_NextText). Needs <sourcemod>.

/** What the clock shows. */
enum
{
	TIMER_RUNNING = 0,  // a wave goes on
	TIMER_WON,          // the wave was won: its final time
	TIMER_FINISHED,     // the last wave was won: the final times of the wave and the run
	TIMER_LOST          // the wave was lost: the clock is back at the won waves
};

/** Setting `mvmTimerClock`. */
enum
{
	TIMER_CLOCK_BOTH = 0,
	TIMER_CLOCK_WAVE,
	TIMER_CLOCK_RUN
};

/** Lines of the right panel, one bit per setting. */
#define TIMER_SHOW_PR    1  // mvmTimesPr
#define TIMER_SHOW_WR    2  // mvmTimesWr
#define TIMER_SHOW_STARS 4  // mvmTimesStars

#define TIMER_NAME_MAX 20   // bytes of a record holder's name that are shown

/** The clock of one player at one moment. All times in whole seconds. */
enum struct TimerView
{
	int state;        // TIMER_*
	int wave;
	int waveSeconds;
	int runSeconds;   // the won waves, and the running one
	int waveBest;     // the player's best before this wave, 0 none yet
	int runBest;
}

/** "0:04 faster than your best" for a final time. */
void Timer_AgainstText(int seconds, int best, char[] out, int maxlen)
{
	if (best <= 0)
	{
		strcopy(out, maxlen, "your first time");
		return;
	}
	if (seconds == best)
	{
		strcopy(out, maxlen, "as fast as your best");
		return;
	}
	char apart[16];
	Times_Clock(seconds > best ? seconds - best : best - seconds, apart, sizeof(apart));
	FormatEx(out, maxlen, "%s %s than your best", apart, seconds > best ? "slower" : "faster");
}

/** The center panel: the wave, an empty line, the run. `clock` is TIMER_CLOCK_*. */
void Timer_CenterText(TimerView view, int clock, char[] out, int maxlen)
{
	char time[16], against[48], run[80];
	out[0] = '\0';
	if (clock != TIMER_CLOCK_RUN)
	{
		Times_Clock(view.waveSeconds, time, sizeof(time));
		if (view.state == TIMER_LOST)
		{
			FormatEx(out, maxlen, "Wave %d lost", view.wave);
		}
		else if (view.state == TIMER_RUNNING)
		{
			FormatEx(out, maxlen, "Wave %d   %s", view.wave, time);
		}
		else
		{
			Timer_AgainstText(view.waveSeconds, view.waveBest, against, sizeof(against));
			FormatEx(out, maxlen, "Wave %d done   %s\n%s", view.wave, time, against);
		}
	}
	if (clock != TIMER_CLOCK_WAVE)
	{
		Times_Clock(view.runSeconds, time, sizeof(time));
		if (view.state == TIMER_FINISHED)
		{
			Timer_AgainstText(view.runSeconds, view.runBest, against, sizeof(against));
			FormatEx(run, sizeof(run), "Run done   %s\n%s", time, against);
		}
		else
		{
			FormatEx(run, sizeof(run), "Run   %s", time);
		}
		Format(out, maxlen, "%s%s%s", out, out[0] == '\0' ? "" : "\n \n", run);
	}
}

/** A name for one line of the panel: no line breaks, at most TIMER_NAME_MAX bytes, no half letter. */
void Timer_Holder(char[] name)
{
	for (int i = 0; name[i] != '\0'; i++)
	{
		if (name[i] > 0 && name[i] < ' ')
		{
			name[i] = ' ';
		}
	}
	TrimString(name);
	if (strlen(name) <= TIMER_NAME_MAX)
	{
		return;
	}
	int end = TIMER_NAME_MAX;
	while (end > 0 && (name[end] & 0xC0) == 0x80)
	{
		end--; // never half of a UTF-8 letter
	}
	name[end] = '\0';
}

/**
 * One block of the right panel: `title`, then PR and WR, then the stars a time of `seconds` still
 * gets. `best` and `record` are 0 without a time yet, `known` is false without star times. Empty
 * when the settings leave nothing to show.
 */
void Timer_PanelText(const char[] title, int show, int best, int record, const char[] holder, int seconds,
	bool known, const int limits[RATING_TIMES], bool ranked, char[] out, int maxlen)
{
	char time[16], stars[48], lines[128];
	if (show & TIMER_SHOW_PR)
	{
		Times_Clock(best, time, sizeof(time));
		FormatEx(lines, sizeof(lines), "PR   %s\n", best > 0 ? time : "no time yet");
	}
	if (show & TIMER_SHOW_WR)
	{
		Times_Clock(record, time, sizeof(time));
		Format(lines, sizeof(lines), "%sWR   %s%s%s\n", lines, record > 0 ? time : "no record yet",
			record > 0 && holder[0] != '\0' ? "   " : "", record > 0 ? holder : "");
	}
	if ((show & TIMER_SHOW_STARS) && known)
	{
		Rating_NextText(seconds, limits, stars, sizeof(stars));
	}
	out[0] = '\0';
	if (lines[0] == '\0' && stars[0] == '\0')
	{
		return;
	}
	// titan-hud reads " \n" as the end of a block, so the gaps inside one have two spaces.
	FormatEx(out, maxlen, "%s\n  \n%s%s%s%s%s \n", title, lines, lines[0] == '\0' || stars[0] == '\0' ? "" : "  \n",
		stars, stars[0] == '\0' ? "" : "\n", ranked ? "" : "  \nThis run is not ranked\n");
}
