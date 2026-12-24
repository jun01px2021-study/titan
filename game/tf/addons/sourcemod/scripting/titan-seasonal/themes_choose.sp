// titan-seasonal: which theme a map gets, and who chose it (titantf/titan#330;
// the themes are themes.sp, the menu is themes_menu.sp).
//
// First to last: Twilight while New Year is on, an admin's choice for this map, Twilight
// and snow in Christmas week (both in themes_dates.sp), the theme saved for this map, the
// one saved for every map of this server, the theme of a Weather Machine (themes_item.sp).
// The saved ones are in data/titan-themes.txt, which this plugin writes itself, so they
// stay after a restart or an update.
//
// The two of the date come and go by themselves (titantf/titan#1768, #1917), on night maps
// and on a map that is running already too. What was chosen or saved before or meanwhile
// is kept, and shows again when they are over. A map with a weak sun gets the sky and the
// fog and keeps its light.
//
// The admin panel uses sm_theme too, with the map it was looking at as the last
// word: when another map runs by then, "always" is still saved for that map and
// "now" does nothing. themes_report.sp tells the panel what is on and why.
//
// A saved preset (themes_presets.sp, titantf/titan#1857) is chosen by its name like any
// other theme. A name that is not known here yet may be a new one: the presets are
// fetched once and the command runs again. `sm_theme presets` only fetches them.

#define THEME_CHECK       10.0  // seconds from one look at the clock to the next
#define THEME_SETTLED     30.0  // a map that has run this long is running, not starting
#define THEME_NAMES_LINE  200   // letters of theme names in one line of chat
#define THEME_FILE        "data/titan-themes.txt"
#define THEME_USAGE       "sm_theme <info|a theme|random|off|auto|presets> [now|next|always|every] [map]"

enum ThemeWhere
{
	ThemeWhere_Now = 0, // this map, until it ends
	ThemeWhere_Next,    // the next map
	ThemeWhere_Always,  // this map, every time
	ThemeWhere_Every    // every map of this server
}

static const char s_sWhere[][] = { "now", "next", "always", "every" };
static const char s_sWhereText[][] = { "this map", "the next map", "this map, always", "every map of this server" };
static const char s_sFromText[][] = { "nothing chosen", "an admin, for this map", "New Year, on every server", "Christmas week, on every server", "saved for this map", "saved for every map", "a Weather Machine" };
static const char s_sFromNames[][] = { "nobody", "admin", "date", "date", "map", "every", "item" }; // for the admin panel

static char s_sMap[PLATFORM_MAX_PATH];     // the name this map is saved under
static int s_iHand = THEME_UNSET;          // an admin's choice for this map ...
static int s_iNext = THEME_UNSET;          // ... for the next one
static int s_iSaved = THEME_UNSET;         // ... for this map, always
static int s_iEvery = THEME_UNSET;         // ... and for every map
static int s_iItem = THEME_UNSET;          // a Weather Machine's, for this map
static ThemeDate s_eDate = ThemeDate_None; // Christmas week or New Year is on, as this map knows it
static ThemeId s_eRandom = Theme_None;     // what "random" is on this map
static ThemeFrom s_eFrom = ThemeFrom_Nobody;
static bool s_bAgain;                      // a command waits for the presets
static int s_iAgainUser;                   // ... whose it is, 0 = the server's own
static char s_sAgain[16];                  // ... and what it said
static char s_sAgainWhen[16];
static char s_sAgainMap[PLATFORM_MAX_PATH];

void ThemeChoose_Init()
{
	ThemeDate_Init();
	RegAdminCmd("sm_theme", Command_Theme, ADMFLAG_CONFIG, "The sky, light and fog of a map: sm_theme <info|a theme|random|off|auto|presets> [now|next|always|every] [map]");
	CreateTimer(THEME_CHECK, Timer_Theme, _, TIMER_REPEAT);
}

/** `sky`: the sky the server has now; a plugin that is replaced leaves its theme's there. */
void ThemeChoose_OnMapStart(const char[] sky)
{
	s_iHand = s_iNext;
	s_iNext = THEME_UNSET;
	s_iItem = THEME_UNSET;
	GetCurrentMap(s_sMap, sizeof(s_sMap));
	GetMapDisplayName(s_sMap, s_sMap, sizeof(s_sMap));
	ThemeChoose_Load();
	ThemeChoose_Roll();

	char dates[256], own[64], every[32], saved[32];
	ThemeDate_Plan(dates, sizeof(dates));
	int sun = Theme_MapLook(own, sizeof(own));
	Theme_ChoiceTitle(s_iSaved, saved, sizeof(saved));
	Theme_ChoiceTitle(s_iEvery, every, sizeof(every));
	LogMessage("Theme: this map has the sky %s and a sun of %d%s; saved for it: %s, for every map: %s; %s",
		own, sun, Theme_MapIsNight() ? " (night already)" : "", saved, every, dates);

	// Loaded while the map runs: one that has a theme already goes on without a fade.
	ThemeChoose_Apply(GetGameTime() < THEME_SETTLED || Theme_IsOurSky(sky));
}

/** The clock: Christmas week or New Year begins or ends while a map is running. */
public Action Timer_Theme(Handle timer)
{
	ThemeDate date = ThemeDate_Now();
	if (s_sMap[0] != '\0' && date != s_eDate)
	{
		ThemeDate_LogTurn(s_eDate, date);
		ThemeChoose_Apply(false);
	}
	ThemeReport_Send(); // one that could not be sent before
	ThemePresets_Tick();
	return Plugin_Continue;
}

/** This map has the Twilight of Christmas week, and its snow. */
bool ThemeChoose_Christmas()
{
	return s_eFrom == ThemeFrom_Christmas;
}

/** Gives the map the theme it should have now. */
void ThemeChoose_Apply(bool atOnce)
{
	ThemeDate date = ThemeDate_Now();
	bool turned = date != s_eDate;
	bool week = ThemeChoose_Christmas();
	s_eDate = date;
	int choice = Theme_Choose(s_iHand, date, s_iSaved, s_iEvery, s_iItem, s_eFrom);
	Theme_Set(choice == THEME_RANDOM ? s_eRandom : view_as<ThemeId>(choice), atOnce, s_sFromText[s_eFrom]);
	if ((turned || week != ThemeChoose_Christmas()) && !atOnce)
	{
		Weather_Refresh(); // also when the map had Twilight already: the week's snow, and a weather that waits or comes back
	}
	ThemeReport_Changed();
}

/** Nobody chose a theme for this map, and the date did not either: a Weather Machine may set one. */
bool ThemeChoose_ItemFree()
{
	return s_eFrom == ThemeFrom_Nobody && ThemeDate_Now() == ThemeDate_None;
}

/** A Weather Machine's theme until the map ends; false leaves the map as it was. */
bool ThemeChoose_SetItem(ThemeId theme)
{
	s_iItem = view_as<int>(theme);
	ThemeChoose_Apply(false);
	if (Theme_Current() == theme)
	{
		return true;
	}
	s_iItem = THEME_UNSET;
	ThemeChoose_Apply(false);
	return false;
}

/** What the admin panel shows (`POST /themes/report`); false before the first map. */
bool ThemeChoose_Fill(JSONObject body)
{
	if (s_sMap[0] == '\0')
	{
		return false;
	}
	char name[16];
	body.SetString("map", s_sMap);
	Theme_ChoiceName(view_as<int>(Theme_Current()), name, sizeof(name));
	body.SetString("theme", name);
	body.SetString("from", s_sFromNames[s_eFrom]);
	Theme_ChoiceName(s_iHand, name, sizeof(name));
	body.SetString("now", name);
	Theme_ChoiceName(s_iNext, name, sizeof(name));
	body.SetString("next", name);
	Theme_ChoiceName(s_iSaved, name, sizeof(name));
	body.SetString("always", name);
	Theme_ChoiceName(s_iEvery, name, sizeof(name));
	body.SetString("every", name);
	body.SetBool("night", Theme_MapIsNight());
	return true;
}

/** The presets are not what they were: a saved choice may be there now, and the one on this map may look different. */
void ThemeChoose_PresetsChanged()
{
	if (s_sMap[0] != '\0')
	{
		ThemeChoose_Load();
		ThemeChoose_Apply(false);
	}
}

/** This preset is gone, and its place may go to another one. */
void ThemeChoose_Forget(int choice)
{
	s_iHand = s_iHand == choice ? THEME_UNSET : s_iHand;
	s_iNext = s_iNext == choice ? THEME_UNSET : s_iNext;
	s_iSaved = s_iSaved == choice ? THEME_UNSET : s_iSaved;
	s_iEvery = s_iEvery == choice ? THEME_UNSET : s_iEvery;
}

/** Another theme for "random" than the last one. */
static void ThemeChoose_Roll()
{
	s_eRandom = Theme_Random(GetURandomInt(), s_eRandom, Theme_MapIsNight());
}

/** Why the map looks as it does. */
void ThemeChoose_Why(char[] why, int maxlen)
{
	strcopy(why, maxlen, s_sFromText[s_eFrom]);
}

/** An admin's choice, from the command or the menu; THEME_UNSET takes back the one for this map or the next. */
void ThemeChoose_Pick(int client, int choice, ThemeWhere where)
{
	if (choice == THEME_RANDOM)
	{
		ThemeChoose_Roll();
	}
	if (where != ThemeWhere_Next)
	{
		s_iItem = THEME_UNSET; // an admin's choice ends a Weather Machine's
	}
	switch (where)
	{
		case ThemeWhere_Now:
		{
			s_iHand = choice;
		}
		case ThemeWhere_Next:
		{
			s_iNext = choice;
		}
		case ThemeWhere_Always:
		{
			s_iHand = THEME_UNSET;
			s_iSaved = choice;
			ThemeChoose_Save(false, s_sMap, s_iSaved);
		}
		case ThemeWhere_Every:
		{
			// The map's own look for every map: everything saved is forgotten.
			bool forget = choice == view_as<int>(Theme_None) || choice == THEME_UNSET;
			s_iHand = THEME_UNSET;
			s_iEvery = forget ? THEME_UNSET : choice;
			s_iSaved = forget ? THEME_UNSET : s_iSaved;
			ThemeChoose_Save(forget, s_sMap, s_iSaved);
		}
	}
	ThemeChoose_Apply(false);

	char title[32], why[32], here[32], dates[64];
	Theme_ChoiceTitle(choice, title, sizeof(title));
	if (choice == THEME_UNSET)
	{
		strcopy(title, sizeof(title), "The usual look");
	}
	ThemeChoose_Why(why, sizeof(why));
	LogAction(client, -1, "\"%L\" chose the theme \"%s\" for %s", client, title, s_sWhereText[where]);
	Theme_CurrentTitle(here, sizeof(here));
	ThemeDate date = ThemeDate_Text(dates, sizeof(dates), "");
	bool saved = where == ThemeWhere_Always || where == ThemeWhere_Every;
	if (date == ThemeDate_NewYear || (date == ThemeDate_Christmas && saved))
	{
		Seasonal_Reply(client, "%s: %s. %s, with %s on every server. Your choice is kept and shows after the holidays.", title, s_sWhereText[where], dates, here);
		return;
	}
	Seasonal_Reply(client, "%s: %s. On this map now: %s (%s).%s", title, s_sWhereText[where], here, why,
		choice == view_as<int>(Theme_Night) && Theme_MapIsNight() ? " It is night on this map already." : "");
}

/** Reads the saved choices. */
static void ThemeChoose_Load()
{
	s_iSaved = THEME_UNSET;
	s_iEvery = THEME_UNSET;
	KeyValues file = ThemeChoose_File();
	char name[16];
	file.GetString("every", name, sizeof(name));
	s_iEvery = Theme_ChoiceByName(name);
	if (file.JumpToKey("maps"))
	{
		file.GetString(s_sMap, name, sizeof(name));
		s_iSaved = Theme_ChoiceByName(name);
	}
	delete file;
}

/** "always" for a map that does not run now, from the admin panel. */
static void ThemeChoose_PickOther(int client, int choice, const char[] map)
{
	ThemeChoose_Save(false, map, choice);
	char title[32];
	Theme_ChoiceTitle(choice, title, sizeof(title));
	LogAction(client, -1, "\"%L\" chose the theme \"%s\" for the map %s, always", client, title, map);
	char dates[80];
	ThemeDate_Text(dates, sizeof(dates), " after the holidays. ");
	Seasonal_Reply(client, "%s: saved for %s. It comes when that map starts%s.", choice == THEME_UNSET ? "The usual look" : title, map, dates);
}

/** Writes the choice for `map` and the one for every map; `forget`: the ones for the other maps go too. */
static void ThemeChoose_Save(bool forget, const char[] map, int choice)
{
	KeyValues file = forget ? new KeyValues("TitanThemes") : ThemeChoose_File();
	char name[16], path[PLATFORM_MAX_PATH];
	Theme_ChoiceName(s_iEvery, name, sizeof(name));
	file.SetString("every", name);
	Theme_ChoiceName(choice, name, sizeof(name));
	file.JumpToKey("maps", true);
	file.SetString(map, name);
	file.Rewind();
	BuildPath(Path_SM, path, sizeof(path), THEME_FILE);
	if (!file.ExportToFile(path))
	{
		LogError("Theme: could not write %s, the choice is lost when the map ends", path);
	}
	delete file;
}

static KeyValues ThemeChoose_File()
{
	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), THEME_FILE);
	KeyValues file = new KeyValues("TitanThemes");
	if (FileExists(path))
	{
		file.ImportFromFile(path);
	}
	return file;
}

/** The names of all themes and presets, in as many lines as they need. */
static void ThemeChoose_Names(int client)
{
	char line[THEME_NAMES_LINE + 24], name[16];
	strcopy(line, sizeof(line), "Themes:");
	for (int i = 1; i < THEME_PRESET + THEME_PRESETS; i++)
	{
		if (i == THEME_PRESET)
		{
			ThemeChoose_NamesLine(client, line);
			strcopy(line, sizeof(line), "Presets:");
		}
		if (i >= view_as<int>(Theme_Count) && i < THEME_PRESET)
		{
			continue; // "random" and the mixes have no name to choose them by
		}
		Theme_ChoiceName(i, name, sizeof(name));
		if (name[0] == '\0')
		{
			continue;
		}
		Format(line, sizeof(line), "%s %s", line, name);
		if (strlen(line) >= THEME_NAMES_LINE)
		{
			ThemeChoose_NamesLine(client, line);
			line[0] = '\0';
		}
	}
	ThemeChoose_NamesLine(client, line);
}

/** A line with names in it. */
static void ThemeChoose_NamesLine(int client, const char[] line)
{
	if (FindCharInString(line, ' ') != -1)
	{
		Seasonal_Reply(client, "%s", line);
	}
}

/** sm_theme <info|a theme|random|off|auto|presets> [now|next|always|every] [map]; a player who types only !theme gets the menu. */
public Action Command_Theme(int client, int args)
{
	if (args < 1 && client != 0)
	{
		ThemeMenu_Show(client);
		return Plugin_Handled;
	}
	char arg[16], when[16], map[PLATFORM_MAX_PATH];
	GetCmdArg(1, arg, sizeof(arg));
	GetCmdArg(2, when, sizeof(when));
	GetCmdArg(3, map, sizeof(map));
	ThemeChoose_Command(client, arg, when, map, false);
	return Plugin_Handled;
}

/** The presets have come, or cannot come now: the command that waited for them runs again. */
void ThemeChoose_Again()
{
	if (!s_bAgain)
	{
		return;
	}
	s_bAgain = false;
	int client = s_iAgainUser == 0 ? 0 : GetClientOfUserId(s_iAgainUser);
	if (client != 0 || s_iAgainUser == 0)
	{
		ThemeChoose_Command(client, s_sAgain, s_sAgainWhen, s_sAgainMap, true);
	}
}

/** `again`: the presets have just been fetched for it. */
static void ThemeChoose_Command(int client, const char[] arg, const char[] when, const char[] map, bool again)
{
	if (arg[0] == '\0' || StrEqual(arg, "info", false))
	{
		char why[32], saved[32], every[32], next[32], here[32], sky[64], dates[64];
		int sun = Theme_MapLook(sky, sizeof(sky));
		ThemeChoose_Why(why, sizeof(why));
		Theme_ChoiceTitle(s_iSaved, saved, sizeof(saved));
		Theme_ChoiceTitle(s_iEvery, every, sizeof(every));
		Theme_ChoiceTitle(s_iNext, next, sizeof(next));
		Theme_CurrentTitle(here, sizeof(here));
		Seasonal_Reply(client, "Theme: %s (%s). Saved for this map: %s, for every map: %s. Chosen for the next map: %s.", here, why, saved, every, next);
		ThemeDate date = ThemeDate_Text(dates, sizeof(dates), "");
		if (date != ThemeDate_None)
		{
			Seasonal_Reply(client, "%s: every server has Twilight%s.", dates,
				date == ThemeDate_NewYear ? ", before every other choice" : " and snow. Only an admin's choice for this map goes before it");
		}
		Seasonal_Reply(client, "The map's own sky is %s, its sun %d%s.", sky, sun, Theme_MapIsNight() ? ", so it is night already" : "");
		Seasonal_Reply(client, "%s", THEME_USAGE);
		ThemeChoose_Names(client);
		return;
	}
	if (StrEqual(arg, "presets", false))
	{
		Seasonal_Reply(client, ThemePresets_Fetch() ? "Fetching the saved presets from the website." : "The website cannot be reached now. The presets are fetched as soon as it can.");
		return;
	}
	int where = when[0] == '\0' ? 0 : -1;
	for (int i = 0; i < sizeof(s_sWhere) && where == -1; i++)
	{
		if (StrEqual(when, s_sWhere[i], false))
		{
			where = i;
		}
	}
	int choice = Theme_ChoiceByName(arg);
	if (where != -1 && choice == THEME_UNSET && !StrEqual(arg, "auto", false) && !again && ThemePresets_Fetch())
	{
		s_bAgain = true;
		s_iAgainUser = client == 0 ? 0 : GetClientUserId(client);
		strcopy(s_sAgain, sizeof(s_sAgain), arg);
		strcopy(s_sAgainWhen, sizeof(s_sAgainWhen), when);
		strcopy(s_sAgainMap, sizeof(s_sAgainMap), map);
		return;
	}
	if (where == -1 || (choice == THEME_UNSET && !StrEqual(arg, "auto", false)))
	{
		Seasonal_Reply(client, "Usage: %s", THEME_USAGE);
		ThemeChoose_Names(client);
		return;
	}
	bool other = map[0] != '\0' && !StrEqual(map, s_sMap, false);
	if (other && where == view_as<int>(ThemeWhere_Now))
	{
		Seasonal_Reply(client, "Nothing changed: %s is over, the map is %s now.", map, s_sMap);
		return;
	}
	if (other && where == view_as<int>(ThemeWhere_Always))
	{
		ThemeChoose_PickOther(client, choice, map);
		return;
	}
	ThemeChoose_Pick(client, choice, view_as<ThemeWhere>(where));
}
