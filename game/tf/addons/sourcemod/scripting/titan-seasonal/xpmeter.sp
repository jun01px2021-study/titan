// titan-seasonal: the server XP meter (#127). The XP that players earn in play
// on this server fills one meter for everyone, shown on the side panel. When it
// is full, TF2's Wheel of Fate (wheel_of_doom) comes and picks one effect for
// everyone, and the meter starts again. The wheel itself is titan-consumables'
// (spinwheel.sp, the one of Spin the Wheel).
//
// - what counts: every XP award in play (TitanEconomy_OnXpEarned). XP packs,
//   gifts, quests and XP from staff come from the web server and never do;
// - the goal follows the server: a full meter costs what the players here earn
//   in titan_xpmeter_minutes, so an x1000 server fills it no faster than a
//   normal one, and never less than titan_xpmeter_goal;
// - at most one wheel per titan_xpmeter_wait minutes, over map changes too;
// - a full meter waits while a team contract, a boss fight or another wheel
//   goes on and between rounds;
// - no meter where no wheel can come: MvM, Attack on Teufort, Dodgeball and the
//   boss modes (TitanConsumables_WheelFits), and where play pays no XP.
// The meter and the rate start again on a map change.

#define XPMETER_TICK 10.0 // seconds
#define XPMETER_OWNER "xpmeter"
#define XPMETER_ORDER 115 // between the supply faucets (110) and the reanimators (120)

// Declared here like titan-effects does for TitanConsumables_TakeEncore: all optional.
native bool TitanConsumables_WheelFits();
native bool TitanConsumables_SpinWheel();
native bool TitanMissions_ContractRunning();

static ConVar s_cvSeasons;
static ConVar s_cvGoal;
static ConVar s_cvMinutes;
static ConVar s_cvWait;

static bool s_bOn;         // as of the last tick
static float s_flShare;    // 0.0 to 1.0
static float s_flPending;  // XP earned since the last tick
static float s_flRate;     // XP of one player in a minute
static float s_flSeen;     // minutes s_flRate is made of
static int s_iWheelAt;     // GetTime() of the meter's last wheel (0 = none)
static char s_sWaits[64];  // why a full meter waits

void XpMeter_MarkOptional()
{
	MarkNativeAsOptional("TitanConsumables_WheelFits");
	MarkNativeAsOptional("TitanConsumables_SpinWheel");
	MarkNativeAsOptional("TitanMissions_ContractRunning");
}

void XpMeter_Init()
{
	s_cvSeasons = CreateConVar("titan_xpmeter_seasons", "halloween",
		"Seasons with the server XP meter that brings the Wheel of Fate, with spaces between: lunar, valentines, aprilFools, rickMay, birthday, halloween, christmas, or all (empty = off)");
	s_cvGoal = CreateConVar("titan_xpmeter_goal", "10000",
		"Fewest XP that fill the server XP meter", _, true, 1.0);
	s_cvMinutes = CreateConVar("titan_xpmeter_minutes", "20",
		"The goal of the server XP meter follows the XP rate: about this many minutes of play fill it (0 = always titan_xpmeter_goal)", _, true, 0.0, true, 240.0);
	s_cvWait = CreateConVar("titan_xpmeter_wait", "15",
		"Fewest minutes between two wheels of the server XP meter", _, true, 15.0, true, 1440.0);
	CreateTimer(XPMETER_TICK, Timer_XpMeter, _, TIMER_REPEAT);
}

void XpMeter_OnMapStart()
{
	XpMeter_Reset();
}

static void XpMeter_Reset()
{
	s_bOn = false;
	s_flShare = 0.0;
	s_flPending = 0.0;
	s_flRate = 0.0;
	s_flSeen = 0.0;
	s_sWaits[0] = '\0';
}

static bool XpMeter_Native(const char[] name)
{
	return GetFeatureStatus(FeatureType_Native, name) == FeatureStatus_Available;
}

/** The season is on, players earn XP here and the wheel can come on this map. */
static bool XpMeter_IsOn()
{
	char seasons[128];
	s_cvSeasons.GetString(seasons, sizeof(seasons));
	return XpMeter_SeasonOn(seasons, g_bHoliday) && !TitanNoPay_Is()
		&& XpMeter_Native("TitanConsumables_SpinWheel") && XpMeter_Native("TitanConsumables_WheelFits")
		&& TitanConsumables_WheelFits();
}

/** titan-economy: a player earned XP in play. */
public void TitanEconomy_OnXpEarned(int client, int milliXp)
{
	if (s_bOn && milliXp > 0)
	{
		s_flPending += float(milliXp) / 1000.0;
	}
}

static int XpMeter_Players()
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Seasonal_IsHuman(i) && GetClientTeam(i) >= 2)
		{
			count++;
		}
	}
	return count;
}

public Action Timer_XpMeter(Handle timer)
{
	if (!XpMeter_IsOn())
	{
		if (s_bOn)
		{
			XpMeter_Reset();
		}
		return Plugin_Continue;
	}
	s_bOn = true;
	int players = XpMeter_Players();
	if (players == 0)
	{
		return Plugin_Continue; // nobody plays: the rate stays what it was
	}
	float minutes = XPMETER_TICK / 60.0;
	float xp = s_flPending;
	s_flPending = 0.0;
	s_flRate = XpMeter_Rate(s_flRate, s_flSeen, xp, players, minutes);
	s_flSeen += minutes;
	s_flShare = XpMeter_Add(s_flShare, xp, XpMeter_Goal(s_cvGoal.FloatValue, s_flRate, players, s_cvMinutes.FloatValue));
	if (s_flShare >= 1.0)
	{
		XpMeter_TrySpin();
	}
	return Plugin_Continue;
}

/** The meter is full: the wheel comes now, or the meter stays full and the next tick asks again. */
static void XpMeter_TrySpin()
{
	int left = XpMeter_WaitLeft(s_iWheelAt, GetTime(), s_cvWait.IntValue);
	if (left > 0)
	{
		FormatEx(s_sWaits, sizeof(s_sWaits), "The next wheel can come in %d min", (left + 59) / 60);
		return;
	}
	if (XpMeter_Native("TitanMissions_ContractRunning") && TitanMissions_ContractRunning())
	{
		strcopy(s_sWaits, sizeof(s_sWaits), "It comes after the team contract");
		return;
	}
	if (XpMeter_BossFight())
	{
		strcopy(s_sWaits, sizeof(s_sWaits), "It comes after the boss fight");
		return;
	}
	if (!TitanConsumables_SpinWheel())
	{
		strcopy(s_sWaits, sizeof(s_sWaits), "It comes as soon as it can"); // between rounds, another wheel, nobody alive
		return;
	}
	s_iWheelAt = GetTime();
	s_flShare = 0.0;
	s_sWaits[0] = '\0';
	Titan_PrintPlainAll("The server XP meter is full! The \x07B36BFFWheel of Fate\x01 picks one effect for everyone.");
	LogMessage("XP meter: full, the wheel comes (%.0f XP a minute per player)", s_flRate);
}

/** titan-consumables: the meter's wheel ended before its effect. The meter is full again; the wait goes on. */
public void TitanConsumables_OnWheelFailed()
{
	if (s_bOn)
	{
		s_flShare = 1.0;
		strcopy(s_sWaits, sizeof(s_sWaits), "It comes as soon as it can");
	}
}

/** One of TF2's bosses, a player who is a boss, a neutral legend or a guest robot is out. */
static bool XpMeter_BossFight()
{
	static const char bosses[][] = { "eyeball_boss", "headless_hatman", "merasmus" };
	for (int i = 0; i < sizeof(bosses); i++)
	{
		if (FindEntityByClassname(-1, bosses[i]) != -1)
		{
			return true;
		}
	}
	bool legends = XpMeter_Native("TitanLegends_IsNeutral");
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && (Titan_IsPlayerBoss(i) || (legends && TitanLegends_IsNeutral(i))))
		{
			return true;
		}
	}
	return false;
}

public void TitanHud_OnPanelRefresh(int client)
{
	if (!Seasonal_IsHuman(client))
	{
		return;
	}
	if (!s_bOn)
	{
		TitanHud_ClearPanel(client, XPMETER_OWNER);
		return;
	}
	char line[64];
	strcopy(line, sizeof(line), "XP earned in play fills it");
	if (s_flShare >= 1.0)
	{
		strcopy(line, sizeof(line), s_sWaits);
	}
	char text[160];
	FormatEx(text, sizeof(text), "Wheel of Fate: %d%%\n%s\n \n", XpMeter_Percent(s_flShare), line);
	TitanHud_SetPanelLine(client, XPMETER_OWNER, XPMETER_ORDER, text);
}
