// titan-mvm: the run timer on the screen (#1653), like the one of a jump server. It only shows
// what times.sp and rating.sp know: it has no clock and no records of its own.
//
//   center panel   the running wave, and the run under it: the won waves and the running one. A won
//                  wave stops it at the final time, against the player's best. A lost wave takes it
//                  back to the won waves. Nothing is drawn in breaks.
//   right panel    the player's best (PR), the best on Titan with its holder (WR), and the stars the
//                  time still gets. titan-hud draws that panel for every plugin (#1413), these are
//                  lines of it, so nothing overwrites anything.
//
// Settings, all on the account: mvmTimer, mvmTimerClock, mvmTimes, mvmTimesPr, mvmTimesWr and
// mvmTimesStars. TF2's own HUD keeps the wave number bar, boss health and team clocks (#1649): this
// timer draws no HUD text.
//
// Another plugin's hint ("New Item: ...") stays TIMER_OTHER_HINT seconds before the clock is back.
//
// Log lines (grep "timer:"), once TIMER_LOG_AT seconds into a wave and at its end:
//   timer: wave <n> of <map> (<popfile>), center "<text>" to <n> players, PR <s> s, WR <s> s, "<stars>"

#define TIMER_OWNER "mvm-timer"
#define TIMER_ORDER_WAVE 10       // above tracked contracts (20 to 29)
#define TIMER_ORDER_RUN 11
#define TIMER_HOLD 12.0           // seconds a final time stays
#define TIMER_HOLD_FINISHED 20.0
#define TIMER_AGAIN 3.0           // an unchanged text is sent again before the panel fades
#define TIMER_OTHER_HINT 4.0
#define TIMER_LOG_AT 10
#define TIMER_HINT_SOUND "UI/hint.wav"

static int s_iTimerState;                        // TIMER_*, of the last ended wave
static int s_iTimerWave;
static float s_flTimerHold;                      // GetEngineTime() until its final time is gone
static char s_sTimerPopfile[PLATFORM_MAX_PATH];  // its mission
static int s_iTimerLogged;                       // wave whose log line is written
static bool s_bTimerSending;                     // the hint is the clock itself
static float s_flTimerOther[MAXPLAYERS + 1];     // until then another hint is on the screen
static float s_flTimerSent[MAXPLAYERS + 1];
static char s_sTimerText[MAXPLAYERS + 1][160];
static int s_iTimerWaveBest[MAXPLAYERS + 1];     // the player's best before the wave ended
static int s_iTimerRunBest[MAXPLAYERS + 1];

void Timer_Init()
{
	UserMsg hint = GetUserMessageId("HintText");
	if (hint != INVALID_MESSAGE_ID)
	{
		HookUserMessage(hint, Timer_OnHint);
	}
	CreateTimer(0.5, Timer_Clock, _, TIMER_REPEAT);
}

void Timer_OnMapStart()
{
	s_flTimerHold = 0.0;
	s_iTimerLogged = 0;
	for (int client = 0; client <= MaxClients; client++)
	{
		Timer_OnDisconnect(client);
	}
}

void Timer_OnDisconnect(int client)
{
	s_flTimerOther[client] = 0.0;
	s_flTimerSent[client] = 0.0;
	s_sTimerText[client][0] = '\0';
	s_iTimerWaveBest[client] = 0;
	s_iTimerRunBest[client] = 0;
}

/** A setting of the player, or its default while the account is not loaded. */
static int Timer_Setting(int client, const char[] key, int fallback)
{
	int value;
	return g_bApi && TitanAPI_GetSetting(client, key, value) ? value : fallback;
}

/** From Novus_EndWave, after times.sp counted the wave. */
void Timer_OnWaveEnd(int wave, bool success)
{
	if (success && s_iTimerState == TIMER_FINISHED && GetEngineTime() < s_flTimerHold)
	{
		return; // the game told the end of the mission first
	}
	Timer_Stop(wave, success ? TIMER_WON : TIMER_LOST, TIMER_HOLD);
}

/** From Event_MissionComplete, after times.sp closed the run's time. */
void Timer_OnMissionEnd()
{
	Timer_Stop(g_iWaveNumber < 1 ? s_iTimerWave : g_iWaveNumber, TIMER_FINISHED, TIMER_HOLD_FINISHED);
}

static void Timer_Stop(int wave, int state, float hold)
{
	s_iTimerWave = wave;
	s_iTimerState = state;
	s_flTimerHold = GetEngineTime() + hold;
	Mvm_Popfile(s_sTimerPopfile, sizeof(s_sTimerPopfile));
	s_iTimerLogged = 0;
	Timer_Draw();
}

/**
 * The clock at this moment, without the player's bests. False when the center panel has nothing to
 * show: in a break, which has the coming wave at 0:00 for the right panel.
 */
static bool Timer_View(TimerView view)
{
	if (Times_InWave())
	{
		view.state = TIMER_RUNNING;
		view.wave = g_iWaveNumber < 1 ? 1 : g_iWaveNumber;
		view.waveSeconds = Times_WaveSeconds();
		view.runSeconds = Times_RunSeconds() + view.waveSeconds;
		return true;
	}
	if (GetEngineTime() < s_flTimerHold)
	{
		char popfile[PLATFORM_MAX_PATH];
		Mvm_Popfile(popfile, sizeof(popfile));
		if (StrEqual(popfile, s_sTimerPopfile)) // else another mission was loaded
		{
			view.state = s_iTimerState;
			view.wave = s_iTimerWave;
			view.waveSeconds = s_iTimerState == TIMER_LOST ? 0 : Times_WaveSeconds();
			view.runSeconds = Times_RunSeconds();
			return true;
		}
	}
	view.state = TIMER_RUNNING;
	view.wave = Mvm_CurrentWave();
	view.waveSeconds = 0;
	view.runSeconds = view.wave <= 1 ? 0 : Times_RunSeconds();
	return false;
}

public Action Timer_Clock(Handle timer)
{
	Timer_Draw();
	return Plugin_Continue;
}

static void Timer_Draw()
{
	TimerView view;
	if (!Mvm_Playing() || !Timer_View(view))
	{
		return;
	}
	char text[160], first[160];
	int sent, firstClient;
	float now = GetEngineTime();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Mvm_IsHuman(client))
		{
			continue;
		}
		if (view.state == TIMER_RUNNING)
		{
			s_iTimerWaveBest[client] = Times_WaveBest(client, view.wave);
			s_iTimerRunBest[client] = Times_MissionBest(client);
		}
		if (Timer_Setting(client, "mvmTimer", 1) == 0)
		{
			continue;
		}
		view.waveBest = s_iTimerWaveBest[client];
		view.runBest = s_iTimerRunBest[client];
		Timer_CenterText(view, Timer_Setting(client, "mvmTimerClock", TIMER_CLOCK_BOTH), text, sizeof(text));
		sent++;
		if (firstClient == 0)
		{
			firstClient = client;
			first = text;
		}
		if (now < s_flTimerOther[client] || (StrEqual(text, s_sTimerText[client]) && now - s_flTimerSent[client] < TIMER_AGAIN))
		{
			continue;
		}
		s_sTimerText[client] = text;
		s_flTimerSent[client] = now;
		s_bTimerSending = true;
		PrintHintText(client, "%s", text);
		s_bTimerSending = false;
		// The game plays a sound with every hint: a clock must be silent.
		StopSound(client, SNDCHAN_STATIC, TIMER_HINT_SOUND);
	}
	if (firstClient != 0 && s_iTimerLogged != view.wave && (view.state != TIMER_RUNNING || view.waveSeconds >= TIMER_LOG_AT))
	{
		s_iTimerLogged = view.wave;
		Timer_Log(view, firstClient, first, sent);
	}
}

/** What the first player with the timer on was sent, without names. */
static void Timer_Log(TimerView view, int client, char text[160], int sent)
{
	char map[PLATFORM_MAX_PATH], popfile[PLATFORM_MAX_PATH], stars[48];
	int limits[RATING_TIMES];
	GetCurrentMap(map, sizeof(map));
	Mvm_Popfile(popfile, sizeof(popfile));
	ReplaceString(text, sizeof(text), "\n \n", " | ");
	ReplaceString(text, sizeof(text), "\n", ", ");
	if (Rating_WaveLimits(view.wave, limits))
	{
		Rating_NextText(view.waveSeconds, limits, stars, sizeof(stars));
	}
	LogMessage("timer: wave %d of %s (%s), center \"%s\" to %d players, PR %d s, WR %d s, \"%s\"", view.wave, map, popfile, text, sent,
		Times_WaveBest(client, view.wave), Times_WaveBest(0, view.wave), stars[0] == '\0' ? "no star times yet" : stars);
}

/** A hint of another plugin or of the game gets its time on the screen. */
public Action Timer_OnHint(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	if (s_bTimerSending)
	{
		return Plugin_Continue;
	}
	for (int i = 0; i < count; i++)
	{
		s_flTimerOther[players[i]] = GetEngineTime() + TIMER_OTHER_HINT;
	}
	return Plugin_Continue;
}

/** titan-hud is about to draw the player's right panel. */
public void TitanHud_OnPanelRefresh(int client)
{
	if (!Mvm_IsHuman(client))
	{
		return;
	}
	TitanHud_ClearPanel(client, TIMER_OWNER);
	if (!Mvm_Playing() || Timer_Setting(client, "mvmTimes", 1) == 0)
	{
		return;
	}
	int show = (Timer_Setting(client, "mvmTimesPr", 1) != 0 ? TIMER_SHOW_PR : 0)
		| (Timer_Setting(client, "mvmTimesWr", 1) != 0 ? TIMER_SHOW_WR : 0)
		| (Timer_Setting(client, "mvmTimesStars", 1) != 0 ? TIMER_SHOW_STARS : 0);
	int clock = Timer_Setting(client, "mvmTimerClock", TIMER_CLOCK_BOTH);
	TimerView view;
	Timer_View(view);
	if (view.wave < 1)
	{
		return; // no mission yet
	}
	char title[16], holder[64], text[256];
	int limits[RATING_TIMES];
	bool known;
	if (clock != TIMER_CLOCK_RUN)
	{
		known = Rating_WaveLimits(view.wave, limits);
		Timer_Record(view.wave, holder, sizeof(holder));
		FormatEx(title, sizeof(title), "Wave %d", view.wave);
		Timer_PanelText(title, show, Times_WaveBest(client, view.wave), Times_WaveBest(0, view.wave), holder, view.waveSeconds,
			known, limits, clock == TIMER_CLOCK_BOTH || Times_Ranked(), text, sizeof(text));
		Timer_Line(client, TIMER_ORDER_WAVE, text);
	}
	if (clock != TIMER_CLOCK_WAVE)
	{
		known = Rating_MissionLimits(limits);
		Timer_Record(0, holder, sizeof(holder));
		Timer_PanelText("Run", show, Times_MissionBest(client), Times_MissionBest(0), holder, view.runSeconds,
			known, limits, Times_Ranked(), text, sizeof(text));
		Timer_Line(client, TIMER_ORDER_RUN, text);
	}
}

/** Who holds the record of a wave, 0 the mission; empty when the website did not say. */
static void Timer_Record(int wave, char[] holder, int maxlen)
{
	if (!Times_BestHolder(wave, holder, maxlen))
	{
		holder[0] = '\0';
	}
	Timer_Holder(holder);
}

static void Timer_Line(int client, int order, const char[] text)
{
	if (text[0] != '\0')
	{
		TitanHud_SetPanelLine(client, TIMER_OWNER, order, text);
	}
}
