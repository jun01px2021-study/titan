// titan-mvm: the texts of the run timer (#1653, #1764), with no game state: the clock in the center
// panel and the records in the right panel, laid out as in the old Novus MvM timer. Included by titan-mvm.sp and by
// tests/test-titan-mvm-timer.sp on its own, after times-pure.sp (Times_Clock) and rating-pure.sp
// (RATING_TIMES, Rating_NextText). Needs <sourcemod>.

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
#define TIMER_LINE_MAX 38   // bytes of a record line: a holder that does not fit is left out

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

/** "0:04 faster" for a final time against the player's best. */
void Timer_AgainstText(int seconds, int best, char[] out, int maxlen)
{
	if (best <= 0)
	{
		strcopy(out, maxlen, "first time");
		return;
	}
	if (seconds == best)
	{
		strcopy(out, maxlen, "same time");
		return;
	}
	char apart[16];
	Times_Clock(seconds > best ? seconds - best : best - seconds, apart, sizeof(apart));
	FormatEx(out, maxlen, "%s %s", apart, seconds > best ? "slower" : "faster");
}

/** What goes on, for the square brackets: "Setup", "Wave 5", "Wave 5 done, 0:04 faster". */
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
				Timer_AgainstText(view.runSeconds, view.runBest, against, sizeof(against));
				FormatEx(out, maxlen, "Mission done, %s", against);
				return;
			}
			Timer_AgainstText(view.waveSeconds, view.waveBest, against, sizeof(against));
			FormatEx(out, maxlen, "Wave %d done, %s", view.wave, against);
		}
	}
}

/**
 * The center panel, always two lines: "12:34 (+1:05)", the run and the wave in it, over "[Wave 5]".
 * `clock` is TIMER_CLOCK_*: with one of the two times only that one is there.
 */
void Timer_CenterText(TimerView view, int clock, char[] out, int maxlen)
{
	char run[16], wave[16], what[64];
	Times_Clock(view.runSeconds, run, sizeof(run));
	Times_Clock(view.waveSeconds, wave, sizeof(wave));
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

/** One line of a record: "PR  2:31 (-1:26)", with what is left to beat it while a wave goes on. */
static void Timer_RecordLine(const char[] name, int best, const char[] holder, int seconds, bool counting, char[] out, int maxlen)
{
	if (best <= 0)
	{
		FormatEx(out, maxlen, "%s  N/A", name);
		return;
	}
	char time[16];
	Times_Clock(best, time, sizeof(time));
	FormatEx(out, maxlen, "%s  %s", name, time);
	if (counting)
	{
		Times_Clock(seconds > best ? seconds - best : best - seconds, time, sizeof(time));
		Format(out, maxlen, "%s (%s%s)", out, seconds > best ? "+" : "-", time);
	}
	if (holder[0] != '\0' && strlen(out) + 2 + strlen(holder) <= TIMER_LINE_MAX)
	{
		Format(out, maxlen, "%s  %s", out, holder);
	}
}

/**
 * The lines of the wave or the mission in the right panel: `title` with the stars a time of `seconds`
 * still gets, then PR and WR. `best` and `record` are 0 without a time yet, `counting` is true while a
 * wave goes on, `known` is false without star times. Empty when the settings leave nothing to show.
 */
void Timer_PanelText(const char[] title, int show, int best, int record, const char[] holder, int seconds, bool counting,
	bool known, const int limits[RATING_TIMES], bool ranked, char[] out, int maxlen)
{
	char line[64];
	out[0] = '\0';
	bool stars = (show & TIMER_SHOW_STARS) != 0 && known;
	if (!stars && (show & (TIMER_SHOW_PR | TIMER_SHOW_WR)) == 0)
	{
		return;
	}
	FormatEx(out, maxlen, "%s%s", title, ranked ? "" : " (unranked)");
	if (stars)
	{
		Rating_NextText(seconds, limits, line, sizeof(line));
		Format(out, maxlen, "%s  %s", out, line);
	}
	StrCat(out, maxlen, "\n");
	if (show & TIMER_SHOW_PR)
	{
		Timer_RecordLine("PR", best, "", seconds, counting, line, sizeof(line));
		Format(out, maxlen, "%s%s\n", out, line);
	}
	if (show & TIMER_SHOW_WR)
	{
		Timer_RecordLine("WR", record, holder, seconds, counting, line, sizeof(line));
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
