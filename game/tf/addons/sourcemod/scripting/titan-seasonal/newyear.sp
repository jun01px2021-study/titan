// titan-seasonal: the New Year event (titantf/titan#1243). Fully automatic:
// on 31 December and 1 January, every hour as another time zone reaches
// midnight (newyear_pure.sp: UTC+14 Kiritimati first, UTC-12 Baker Island
// last), the server marks it the way the portfolio room's live mode does:
//   - a minute before, word of it in chat, naming the zone and its cities, and
//     a sky clock over the map counting down ("Midnight in Tokyo 0:42");
//   - ten, nine, ... one: the number on the sky clock and on every HUD, with
//     the announcer's five to one;
//   - at nought "2027 in Tokyo" in rainbow over the map, a chat line and the
//     old MvM victory fireworks (fireworks.sp) for NY_CELEBRATE seconds.
// The sky clock is one point_worldtext (stock TF2, nothing to download) turned
// to every viewer and sent to every player, over the middle of the play area
// and well under the sky (sky.sp). A HUD line near the top shows the same for
// players indoors, and carries it alone where the map has no room for the
// clock (indoors, a low skybox).
//
// It is all driven by the clock, checked four times a second, so a map change
// or a plugin reload in the middle picks the countdown up where it is. Nothing
// touches the round, its timer or its result. Off with `titan_newyear 0`.
//
// `sm_newyear` (root) shows the next midnight and the sky clock's spot;
// `sm_newyear test [utc offset] [seconds]` runs a full countdown now (default
// UTC+14, midnight in 20 s), `sm_newyear stop` ends it. Every stage logs one
// "New Year:" line (start, heads-up, each second, fireworks, done).
//
// Not yet in each player's own time zone (#960): the game has no player time
// zone; the lines name the zone and its cities instead.

#define NY_COLOR       "\x07FFD700"
#define NY_SOUND_CHEER "ui/itemcrate_smash_ultrarare_fireworks.wav"

static ConVar s_cvNewYear;
static Handle s_hNewYearHud;
static int s_iTestAt;           // a forced test midnight (unix), 0 = none
static int s_iTestZone;
static int s_iNextCheck;        // no midnight near before this (unix)
static int s_iStageAt;          // the midnight the stages below belong to
static int s_iHeadsUpAt;        // heads-up told for this midnight
static int s_iStepAt;           // countdown second last shown
static int s_iStep;
static int s_iCelebratedAt;     // fireworks started for this midnight on this map
static int s_iClockRef = INVALID_ENT_REFERENCE;
static bool s_bClockRainbow;
static char s_sClockText[64];

static const int g_iNYGold[4] = { 255, 215, 0, 255 };

void NewYear_Init()
{
	s_cvNewYear = CreateConVar("titan_newyear", "1", "New Year countdown and fireworks on 31 Dec / 1 Jan as each time zone reaches midnight (1 = on)", _, true, 0.0, true, 1.0);
	s_hNewYearHud = CreateHudSynchronizer();
	RegAdminCmd("sm_newyear", Command_NewYear, ADMFLAG_ROOT, "New Year countdown: sm_newyear [test [utc offset] [seconds] | stop]");
	CreateTimer(0.25, Timer_NewYear, _, TIMER_REPEAT);
	int now = GetTime();
	int turn = NY_YearNear(now);
	char first[32], last[32];
	NY_FormatUtc(NY_DaysFromCivil(turn, 1, 1) * 86400 - NY_FIRST_ZONE * 3600, first, sizeof(first));
	NY_FormatUtc(NY_DaysFromCivil(turn, 1, 1) * 86400 - NY_LAST_ZONE * 3600, last, sizeof(last));
	LogMessage("New Year: watching %d midnights into %d, from %s (UTC+%d Kiritimati) to %s (UTC%d Baker Island)",
		NY_ZONES, turn, first, NY_FIRST_ZONE, last, NY_LAST_ZONE);
}

void NewYear_OnMapStart()
{
	Sky_OnMapStart();
	Fireworks_OnMapStart();
	PrecacheSound(NY_SOUND_CHEER);
	char sound[48];
	for (int i = 1; i <= 5; i++)
	{
		Format(sound, sizeof(sound), "vo/announcer_ends_%dsec.mp3", i);
		PrecacheSound(sound);
	}
	s_iClockRef = INVALID_ENT_REFERENCE;
	s_iCelebratedAt = 0; // a new map in the middle of the fireworks gets the rest of them
	s_iNextCheck = 0;
}

/** On unload: no sky clock left behind (a reload picks the countdown up again from the clock). */
void NewYear_OnPluginEnd()
{
	NewYear_RemoveClock();
	Fireworks_Stop();
}

/** The midnight being watched: the forced test one, else the next on the calendar. */
static bool NewYear_Moment(int now, int &at, int &hours, int &year, bool &test)
{
	test = s_iTestAt != 0;
	if (test)
	{
		at = s_iTestAt;
		hours = s_iTestZone;
		year = NY_YearNear(now);
		return true;
	}
	// A few seconds past the linger, so the end stage (clock away, "done" line) runs too.
	return s_cvNewYear.BoolValue && NY_NextMidnight(now, at, hours, year, NY_LINGER + 5);
}

public Action Timer_NewYear(Handle timer)
{
	int now = GetTime();
	if (s_iTestAt == 0 && now < s_iNextCheck)
	{
		return Plugin_Continue;
	}
	int at, hours, year;
	bool test;
	if (!NewYear_Moment(now, at, hours, year, test))
	{
		NewYear_RemoveClock();
		s_iNextCheck = now + 60;
		return Plugin_Continue;
	}
	int wait = at - now;
	if (wait > NY_HEADS_UP)
	{
		NewYear_RemoveClock();
		s_iNextCheck = test ? 0 : at - NY_HEADS_UP - 2;
		return Plugin_Continue;
	}
	if (s_iStageAt != at)
	{
		s_iStageAt = at;
		s_iHeadsUpAt = 0;
		s_iStepAt = 0;
		s_iStep = 0;
	}
	char tag[16];
	strcopy(tag, sizeof(tag), test ? " (test)" : "");
	char zone[16], first[40], places[128];
	NY_ZoneLabel(hours, zone, sizeof(zone));
	NY_FirstPlace(hours, first, sizeof(first));
	NY_Places(hours, places, sizeof(places));
	if (wait > NY_COUNT)
	{
		NewYear_HeadsUp(at, wait, year, zone, first, places, tag);
	}
	else if (wait > 0)
	{
		NewYear_Count(at, wait, first, zone, tag);
	}
	else if (wait > -NY_LINGER)
	{
		NewYear_Celebrate(at, wait, year, zone, first, places, tag);
	}
	else
	{
		NewYear_End(at, zone, tag, test);
	}
	return Plugin_Continue;
}

static void NewYear_HeadsUp(int at, int wait, int year, const char[] zone, const char[] first, const char[] places, const char[] tag)
{
	if (s_iHeadsUpAt != at)
	{
		s_iHeadsUpAt = at;
		char where[192];
		Sky_Describe(where, sizeof(where));
		LogMessage("New Year%s: heads-up %s (%s): midnight into %d in %d s; %s", tag, zone, places, year, wait, where);
		Titan_PrintPlainAll("%sAlmost midnight in %s\x01 (%s): %d is about to reach %s.", NY_COLOR, first, zone, year, places);
	}
	char line[64];
	Format(line, sizeof(line), "Midnight in %s %d:%02d", first, wait / 60, wait % 60);
	NewYear_ShowClock(line, false);
	NewYear_Hud(line, 255, 215, 0); // also for players indoors, who cannot see the sky clock
}

static void NewYear_Count(int at, int wait, const char[] first, const char[] zone, const char[] tag)
{
	if (s_iStepAt == at && s_iStep == wait)
	{
		return;
	}
	s_iStepAt = at;
	s_iStep = wait;
	LogMessage("New Year%s: countdown %s: %d", tag, zone, wait);
	char number[8];
	IntToString(wait, number, sizeof(number));
	NewYear_ShowClock(number, false);
	char line[64];
	Format(line, sizeof(line), "Midnight in %s\n%d", first, wait);
	NewYear_Hud(line, 255, 215, 0);
	if (wait <= 5)
	{
		char sound[48];
		Format(sound, sizeof(sound), "vo/announcer_ends_%dsec.mp3", wait);
		EmitSoundToAll(sound);
	}
}

static void NewYear_Celebrate(int at, int wait, int year, const char[] zone, const char[] first, const char[] places, const char[] tag)
{
	char title[64];
	Format(title, sizeof(title), "%d in %s", year, first);
	int left = NY_CELEBRATE + wait; // wait is 0 or less: seconds since midnight
	if (s_iCelebratedAt != at && left > 0)
	{
		s_iCelebratedAt = at;
		Fireworks_Start(GetTime() + left);
		EmitSoundToAll(NY_SOUND_CHEER);
		Titan_PrintPlainAll("%sHappy New Year!\x01 It just turned %d in %s (%s).", NY_COLOR, year, places, zone);
		LogMessage("New Year%s: fireworks %s (%s): happy %d, %d s%s", tag, zone, places, year, left,
			wait < 0 ? " (late: map change or reload after midnight)" : "");
	}
	NewYear_ShowClock(title, true);
	if (wait > -NY_CELEBRATE)
	{
		Format(title, sizeof(title), "Happy New Year!\n%d in %s", year, first);
		NewYear_Hud(title, 255, 255, 255);
	}
}

static void NewYear_End(int at, const char[] zone, const char[] tag, bool test)
{
	NewYear_RemoveClock();
	Fireworks_Stop();
	if (s_iStageAt == at)
	{
		s_iStageAt = 0;
		LogMessage("New Year%s: done %s: %d firework shells", tag, zone, Fireworks_Launched());
	}
	if (test)
	{
		s_iTestAt = 0;
		LogMessage("New Year: test countdown finished");
	}
	s_iNextCheck = 0;
}

/** The countdown line on every human's HUD, near the top (sent again only when it changes, or to refresh it). */
static void NewYear_Hud(const char[] text, int r, int g, int b)
{
	static char last[64];
	static int lastSent;
	int now = GetTime();
	if (StrEqual(text, last) && now - lastSent < 1)
	{
		return;
	}
	strcopy(last, sizeof(last), text);
	lastSent = now;
	SetHudTextParams(-1.0, 0.16, 1.2, r, g, b, 255, 0, 0.0, 0.0, 0.2);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Seasonal_IsHuman(client))
		{
			ShowSyncHudText(client, s_hNewYearHud, "%s", text);
		}
	}
}

/** Shows `text` on the sky clock (made on first use); false where the map has no room for it. */
static bool NewYear_ShowClock(const char[] text, bool rainbow)
{
	int clock = EntRefToEntIndex(s_iClockRef);
	if (clock != INVALID_ENT_REFERENCE && rainbow != s_bClockRainbow)
	{
		RemoveEntity(clock); // the rainbow is a spawn key: a new clock
		clock = INVALID_ENT_REFERENCE;
	}
	if (clock == INVALID_ENT_REFERENCE)
	{
		float pos[3], size;
		if (!Sky_ClockSpot(pos, size) || !Titan_CanSpawnEntity())
		{
			return false;
		}
		clock = CreateEntityByName("point_worldtext");
		if (clock <= MaxClients || !IsValidEntity(clock))
		{
			return false;
		}
		char value[32];
		DispatchKeyValue(clock, "message", text);
		FormatEx(value, sizeof(value), "%.0f", size);
		DispatchKeyValue(clock, "textsize", value);
		DispatchKeyValue(clock, "font", "0");        // TF2 Build, outlined
		DispatchKeyValue(clock, "orientation", "1"); // turned to every viewer
		DispatchKeyValue(clock, "rainbow", rainbow ? "1" : "0");
		FormatEx(value, sizeof(value), "%d %d %d %d", g_iNYGold[0], g_iNYGold[1], g_iNYGold[2], g_iNYGold[3]);
		DispatchKeyValue(clock, "color", value);
		DispatchSpawn(clock);
		TeleportEntity(clock, pos, NULL_VECTOR, NULL_VECTOR);
		s_iClockRef = EntIndexToEntRef(clock);
		s_bClockRainbow = rainbow;
		strcopy(s_sClockText, sizeof(s_sClockText), text);
	}
	else if (!StrEqual(text, s_sClockText))
	{
		Titan_SetWorldTextMessage(clock, text);
		strcopy(s_sClockText, sizeof(s_sClockText), text);
	}
	// Sent to every player wherever they stand, not only to those whose view (PVS) holds it.
	SetEdictFlags(clock, GetEdictFlags(clock) | FL_EDICT_ALWAYS);
	return true;
}

static void NewYear_RemoveClock()
{
	int clock = EntRefToEntIndex(s_iClockRef);
	if (clock != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(clock);
	}
	s_iClockRef = INVALID_ENT_REFERENCE;
}

public Action Command_NewYear(int client, int args)
{
	char sub[16];
	GetCmdArg(1, sub, sizeof(sub));
	int now = GetTime();
	if (StrEqual(sub, "test", false))
	{
		int zone = NY_FIRST_ZONE;
		int lead = 20;
		if (args >= 2)
		{
			char arg[8];
			GetCmdArg(2, arg, sizeof(arg));
			zone = StringToInt(arg);
		}
		if (args >= 3)
		{
			char arg[8];
			GetCmdArg(3, arg, sizeof(arg));
			lead = StringToInt(arg);
		}
		if (zone > NY_FIRST_ZONE || zone < NY_LAST_ZONE || lead < NY_COUNT + 1 || lead > NY_HEADS_UP)
		{
			Seasonal_Reply(client, "Usage: sm_newyear test [utc offset %d..%d] [seconds %d..%d]", NY_LAST_ZONE, NY_FIRST_ZONE, NY_COUNT + 1, NY_HEADS_UP);
			return Plugin_Handled;
		}
		NewYear_RemoveClock();
		Fireworks_Stop();
		s_iTestAt = now + lead;
		s_iTestZone = zone;
		s_iStageAt = 0;
		s_iNextCheck = 0;
		char label[16], places[128], where[192];
		NY_ZoneLabel(zone, label, sizeof(label));
		NY_Places(zone, places, sizeof(places));
		Sky_Describe(where, sizeof(where));
		LogMessage("New Year: test countdown started by %L: %s (%s), midnight in %d s; %s", client, label, places, lead, where);
		Seasonal_Reply(client, "Test countdown for %s: midnight in %d s.", label, lead);
		return Plugin_Handled;
	}
	if (StrEqual(sub, "stop", false))
	{
		bool running = s_iTestAt != 0;
		s_iTestAt = 0;
		s_iStageAt = 0;
		s_iNextCheck = 0;
		NewYear_RemoveClock();
		Fireworks_Stop();
		if (running)
		{
			LogMessage("New Year: test countdown stopped by %L", client);
		}
		Seasonal_Reply(client, running ? "Test countdown stopped." : "No test countdown is running.");
		return Plugin_Handled;
	}
	char where[192];
	Sky_Describe(where, sizeof(where));
	int at, hours, year;
	int turn = NY_YearNear(now);
	int base = NY_DaysFromCivil(turn, 1, 1) * 86400;
	if (NY_NextMidnight(now, at, hours, year))
	{
		char label[16], when[32];
		NY_ZoneLabel(hours, label, sizeof(label));
		NY_FormatUtc(at, when, sizeof(when));
		Seasonal_Reply(client, "Next midnight: %s at %s (in %d s). %s", label, when, at - now, s_cvNewYear.BoolValue ? "" : "titan_newyear is 0: it will not run.");
	}
	else if (now < base - NY_FIRST_ZONE * 3600)
	{
		char when[32];
		NY_FormatUtc(base - NY_FIRST_ZONE * 3600, when, sizeof(when));
		Seasonal_Reply(client, "The first midnight into %d is at %s (UTC+%d).", turn, when, NY_FIRST_ZONE);
	}
	else
	{
		Seasonal_Reply(client, "Every midnight into %d has passed.", turn);
	}
	Seasonal_Reply(client, "This map: %s.", where);
	return Plugin_Handled;
}
