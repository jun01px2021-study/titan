// Tests of the run timer's texts (titan-mvm/timer-pure.sp, #1653): a running, won and lost wave, the
// end of the run, no record yet, and every setting.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/times-pure.sp"
#include "../titan-mvm/rating-pure.sp"
#include "../titan-mvm/timer-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm timer",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/timer-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

static const int s_iLimits[RATING_TIMES] = { 70, 90, 110, 140 };

#define SHOW_ALL (TIMER_SHOW_PR | TIMER_SHOW_WR | TIMER_SHOW_STARS)

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-timer");
	Tests_Run("Timer_CenterText: running", Test_Running);
	Tests_Run("Timer_CenterText: won", Test_Won);
	Tests_Run("Timer_CenterText: finished", Test_Finished);
	Tests_Run("Timer_CenterText: lost", Test_Lost);
	Tests_Run("Timer_PanelText: records", Test_Panel);
	Tests_Run("Timer_PanelText: nothing known", Test_PanelNew);
	Tests_Run("Timer_PanelText: settings", Test_PanelSettings);
	Tests_Run("Timer_Holder", Test_Holder);
	Tests_End();
}

/** Wave 3 at 1:05 of a run at 12:31. */
static void Center_Is(const char[] label, int state, int clock, int waveBest, int runBest, const char[] want)
{
	TimerView view;
	view.state = state;
	view.wave = 3;
	view.waveSeconds = 65;
	view.runSeconds = 751;
	view.waveBest = waveBest;
	view.runBest = runBest;
	char out[160];
	Timer_CenterText(view, clock, out, sizeof(out));
	AssertStrEq(label, out, want);
}

void Test_Running()
{
	Center_Is("both", TIMER_RUNNING, TIMER_CLOCK_BOTH, 69, 0, "Wave 3   1:05\n \nRun   12:31");
	Center_Is("wave only", TIMER_RUNNING, TIMER_CLOCK_WAVE, 69, 0, "Wave 3   1:05");
	Center_Is("run only", TIMER_RUNNING, TIMER_CLOCK_RUN, 69, 0, "Run   12:31");
}

void Test_Won()
{
	Center_Is("faster", TIMER_WON, TIMER_CLOCK_BOTH, 69, 0, "Wave 3 done   1:05\n0:04 faster than your best\n \nRun   12:31");
	Center_Is("slower", TIMER_WON, TIMER_CLOCK_WAVE, 60, 0, "Wave 3 done   1:05\n0:05 slower than your best");
	Center_Is("equal", TIMER_WON, TIMER_CLOCK_WAVE, 65, 0, "Wave 3 done   1:05\nas fast as your best");
	Center_Is("no time before", TIMER_WON, TIMER_CLOCK_WAVE, 0, 0, "Wave 3 done   1:05\nyour first time");
	Center_Is("run only", TIMER_WON, TIMER_CLOCK_RUN, 69, 0, "Run   12:31");
}

void Test_Finished()
{
	Center_Is("both", TIMER_FINISHED, TIMER_CLOCK_BOTH, 0, 761,
		"Wave 3 done   1:05\nyour first time\n \nRun done   12:31\n0:10 faster than your best");
	Center_Is("run only", TIMER_FINISHED, TIMER_CLOCK_RUN, 0, 0, "Run done   12:31\nyour first time");
}

void Test_Lost()
{
	Center_Is("both", TIMER_LOST, TIMER_CLOCK_BOTH, 69, 0, "Wave 3 lost\n \nRun   12:31");
	Center_Is("wave only", TIMER_LOST, TIMER_CLOCK_WAVE, 69, 0, "Wave 3 lost");
	Center_Is("run only", TIMER_LOST, TIMER_CLOCK_RUN, 69, 0, "Run   12:31");
}

static void Panel_Is(const char[] label, int show, int best, int record, int seconds, bool known, bool ranked, const char[] want)
{
	char out[256];
	Timer_PanelText("Wave 3", show, best, record, "Medic", seconds, known, s_iLimits, ranked, out, sizeof(out));
	AssertStrEq(label, out, want);
}

void Test_Panel()
{
	Panel_Is("5 stars", SHOW_ALL, 65, 58, 12, true, true,
		"Wave 3\n  \nPR   1:05\nWR   0:58   Medic\n  \n5 stars until 1:10\n \n");
	Panel_Is("the next limit", SHOW_ALL, 65, 58, 71, true, true,
		"Wave 3\n  \nPR   1:05\nWR   0:58   Medic\n  \n4 stars until 1:30\n \n");
	Panel_Is("every limit is over", SHOW_ALL, 65, 58, 141, true, true,
		"Wave 3\n  \nPR   1:05\nWR   0:58   Medic\n  \n1 star\n \n");
	Panel_Is("not ranked", SHOW_ALL, 65, 58, 12, true, false,
		"Wave 3\n  \nPR   1:05\nWR   0:58   Medic\n  \n5 stars until 1:10\n  \nThis run is not ranked\n \n");
}

void Test_PanelNew()
{
	Panel_Is("no times", SHOW_ALL, 0, 0, 0, false, true, "Wave 3\n  \nPR   no time yet\nWR   no record yet\n \n");
	Panel_Is("no time of the player", SHOW_ALL, 0, 58, 0, false, true, "Wave 3\n  \nPR   no time yet\nWR   0:58   Medic\n \n");
}

void Test_PanelSettings()
{
	Panel_Is("PR", TIMER_SHOW_PR, 65, 58, 12, true, true, "Wave 3\n  \nPR   1:05\n \n");
	Panel_Is("WR", TIMER_SHOW_WR, 65, 58, 12, true, true, "Wave 3\n  \nWR   0:58   Medic\n \n");
	Panel_Is("stars", TIMER_SHOW_STARS, 65, 58, 12, true, true, "Wave 3\n  \n5 stars until 1:10\n \n");
	Panel_Is("all off", 0, 65, 58, 12, true, true, "");
	Panel_Is("only stars, not known", TIMER_SHOW_STARS, 65, 58, 12, false, false, "");
}

static void Holder_Is(const char[] name, const char[] want)
{
	char out[64];
	strcopy(out, sizeof(out), name);
	Timer_Holder(out);
	AssertStrEq(want, out, want);
}

void Test_Holder()
{
	Holder_Is("Medic", "Medic");
	Holder_Is(" two\nlines ", "two lines");
	Holder_Is("12345678901234567890123", "12345678901234567890");
	Holder_Is("1234567890123456789é", "1234567890123456789"); // the letter has two bytes
}
