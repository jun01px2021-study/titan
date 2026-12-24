// titan-mvm: the texts of the run timer (#1653, #1764), with no game state: the clock in the center
// panel and the records in the right panel, laid out as in the old Novus MvM timer. Included by titan-mvm.sp and by
// tests/test-titan-mvm-timer.sp on its own, after times-pure.sp (Times_Text, TIMES_STATE_*) and
// rating-pure.sp (RATING_TIMES, Rating_NextText). Needs <sourcemod>.

/** What the clock shows. */
enum
{
	TIMER_RUNNING = 0,  // a wave goes on
	TIMER_WON,          // the wave was won: its final time
	TIMER_FINISHED,     // the last wave was won: the final times of the wave and the run
	TIMER_LOST,         // the wave was lost: where its clock stopped
	TIMER_SETUP         // a break: the won waves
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

#define TIMER_PANEL_GAP " \n"  // a blank line: titan-hud ends its blocks with the same one

#define TIMER_NAME_MAX 20   // bytes of a record holder's name that are shown
#define TIMER_LINE_MAX 46   // bytes of a record line: a holder that does not fit is left out

/** The clock of one player at one moment. All times in milliseconds, the bests as times-pure.sp has them. */
enum struct TimerView
{
	int state;        // TIMER_*
	int wave;
	int waveMs;
	int runMs;        // the won waves, and the running one
	int waveBest;     // the player's best before this wave, 0 none yet
	int runBest;
}

/** "0:04.250 faster" for a final time against the player's best. */
void Timer_AgainstText(int ms, int best, char[] out, int maxlen)
{
	if (best <= 0)
	{
		strcopy(out, maxlen, "first time");
		return;
	}
	int distance = Times_Apart(ms, best);
	if (Times_Ms(distance) == 0)
	{
		strcopy(out, maxlen, "same time");
		return;
	}
	char apart[TIMES_LEN];
	Times_Text(distance, apart, sizeof(apart));
	FormatEx(out, maxlen, "%s %s", apart, ms > Times_Ms(best) ? "slower" : "faster");
}

/** What goes on, for the square brackets: "Setup", "Wave 5", "Wave 5 done, 0:04.250 faster". */
static void Timer_StateText(TimerView view, int clock, char[] out, int maxlen)
{
	char against[32];
	switch (view.state)
	{
		case TIMER_SETUP:
		{
			strcopy(out, maxlen, "Setup");
		}
		case TIMER_RUNNING:
		{
			FormatEx(out, maxlen, "Wave %d", view.wave);
		}
		case TIMER_LOST:
		{
			FormatEx(out, maxlen, "Wave %d lost", view.wave);
		}
		default:
		{
			if (view.state == TIMER_FINISHED && clock != TIMER_CLOCK_WAVE)
			{
				Timer_AgainstText(view.runMs, view.runBest, against, sizeof(against));
				FormatEx(out, maxlen, "Mission done, %s", against);
				return;
			}
			Timer_AgainstText(view.waveMs, view.waveBest, against, sizeof(against));
			FormatEx(out, maxlen, "Wave %d done, %s", view.wave, against);
		}
	}
}

/**
 * The center panel, always two lines: "12:34.567 (+1:05.123)", the run and the wave in it, over "[Wave 5]".
 * `clock` is TIMER_CLOCK_*: with one of the two times only that one is there.
 */
void Timer_CenterText(TimerView view, int clock, char[] out, int maxlen)
{
	char run[TIMES_LEN], wave[TIMES_LEN], what[64];
	Times_Text(view.runMs, run, sizeof(run));
	Times_Text(view.waveMs, wave, sizeof(wave));
	Timer_StateText(view, clock, what, sizeof(what));
	if (clock == TIMER_CLOCK_BOTH && view.state != TIMER_SETUP)
	{
		FormatEx(out, maxlen, "%s (+%s)\n[%s]", run, wave, what);
		return;
	}
	FormatEx(out, maxlen, "%s\n[%s]", clock == TIMER_CLOCK_WAVE ? wave : run, what);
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

/** One line of a record: "PR  2:31.250 (-1:26.127)", with what is left to beat it while a wave goes on. */
static void Timer_RecordLine(const char[] name, int best, const char[] holder, int ms, bool counting, char[] out, int maxlen)
{
	if (best <= 0)
	{
		FormatEx(out, maxlen, "%s  none yet", name);
		return;
	}
	char time[TIMES_LEN];
	Times_Text(best, time, sizeof(time));
	FormatEx(out, maxlen, "%s  %s", name, time);
	if (counting)
	{
		Times_Text(Times_Apart(ms, best), time, sizeof(time));
		Format(out, maxlen, "%s (%s%s)", out, ms > Times_Ms(best) ? "+" : "-", time);
	}
	if (holder[0] != '\0' && strlen(out) + 2 + strlen(holder) <= TIMER_LINE_MAX)
	{
		Format(out, maxlen, "%s  %s", out, holder);
	}
}

/**
 * The lines of the wave or the mission in the right panel: `title` with the stars a time of `ms`
 * still gets, then PR and WR. `best` and `record` are 0 without a time yet, `counting` is true while a
 * wave goes on, `known` is false when the wave or mission has no star times, which the title then says,
 * `state` is TIMES_STATE_*. Empty when the settings leave nothing to show.
 */
void Timer_PanelText(const char[] title, int show, int best, int record, const char[] holder, int ms, bool counting,
	bool known, const int limits[RATING_TIMES], int state, char[] out, int maxlen)
{
	char line[64];
	out[0] = '\0';
	if ((show & (TIMER_SHOW_PR | TIMER_SHOW_WR | TIMER_SHOW_STARS)) == 0)
	{
		return;
	}
	static const char marks[][] = { "", " (unranked)", " (invalid)" };
	FormatEx(out, maxlen, "%s%s", title, marks[state]);
	if (show & TIMER_SHOW_STARS)
	{
		strcopy(line, sizeof(line), "no star times");
		if (known)
		{
			Rating_NextText(ms, limits, line, sizeof(line));
		}
		Format(out, maxlen, "%s  %s", out, line);
	}
	StrCat(out, maxlen, "\n");
	if (show & TIMER_SHOW_PR)
	{
		Timer_RecordLine("PR", best, "", ms, counting, line, sizeof(line));
		Format(out, maxlen, "%s%s\n", out, line);
	}
	if (show & TIMER_SHOW_WR)
	{
		Timer_RecordLine("WR", record, holder, ms, counting, line, sizeof(line));
		Format(out, maxlen, "%s%s\n", out, line);
	}
}

/** The wave's lines, a blank line and the mission's; without the blank line when one of them is empty. */
void Timer_JoinPanel(const char[] wave, const char[] mission, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "%s%s%s", wave, wave[0] != '\0' && mission[0] != '\0' ? TIMER_PANEL_GAP : "", mission);
}

/**
 * The stars a running wave and its mission still get, as one number to compare: 54 is five for the wave
 * and four for the mission. 0 for the one whose star times are not known.
 */
int Timer_StarsLeft(int waveStars, int missionStars)
{
	return waveStars * 10 + missionStars;
}

/** Whether the wave or the mission lost a star between two Timer_StarsLeft, and neither got one back. */
bool Timer_StarLost(int before, int now)
{
	return now != before && now / 10 <= before / 10 && now % 10 <= before % 10 && now / 10 > 0 && now % 10 > 0;
}
