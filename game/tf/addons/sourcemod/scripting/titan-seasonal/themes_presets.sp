// titan-seasonal: the presets admins saved (titantf/titan#1857). The website keeps them,
// so one that is made on one server is there on all of them. They are fetched at every
// map start, every half hour and when the website says so (`sm_theme presets`), and
// kept in data/titan-theme-presets.json: a server that cannot reach the website goes on
// with the ones it had.
//
// Saving, renaming, copying, deleting and "every server" are the website's to do
// (`POST /themes/presets/save`, `/themes/presets/delete`, `/themes/every`): it checks that
// this admin may, writes it in the staff log and tells the other servers.

#define THEME_PRESETS_FILE   "data/titan-theme-presets.json"
#define THEME_PRESETS_EVERY  1800.0 // seconds between two looks at the website
#define THEME_PRESETS_LOST   60.0   // no answer after this long: it is not coming
#define THEME_PRESETS_MAX    300.0  // the longest wait after an error
#define THEME_NAME_WAIT      45.0   // seconds to type a name
#define THEME_NAME_LEAST     2      // letters, as on the website
#define THEME_NAME_MOST      24

static bool s_bPresetsRead;        // the file, once
static bool s_bPresetsBusy;
static bool s_bPresetsAgain;       // asked for while the last one was still on its way
static int s_iPresets;             // the number of the last request
static int s_iPresetsFails;
static float s_flPresetsSent;
static float s_flPresetsNext;      // not before
static ThemePost s_ePost[MAXPLAYERS + 1];   // what this admin is doing
static char s_sPost[MAXPLAYERS + 1][16];    // ... with which preset
static float s_flPost[MAXPLAYERS + 1];      // ... since when it is with the website, 0 = not

/** Before the saved choices are read: one of them can be a preset. */
void ThemePresets_OnMapStart()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_flPost[client] = 0.0;
	}
	if (!s_bPresetsRead)
	{
		s_bPresetsRead = true;
		char path[PLATFORM_MAX_PATH];
		BuildPath(Path_SM, path, sizeof(path), THEME_PRESETS_FILE);
		JSONObject body = FileExists(path) ? JSONObject.FromFile(path) : null;
		if (body != null)
		{
			ThemePresets_Take(body);
			delete body;
		}
		LogMessage("Theme: %d saved presets from the last time", ThemePresets_Count());
	}
	s_flPresetsNext = 0.0;
	ThemePresets_Tick();
}

int ThemePresets_Count()
{
	int count = 0;
	for (int i = THEME_PRESET; i < THEME_PRESET + THEME_PRESETS; i++)
	{
		count += g_ThemeOwn[i - view_as<int>(Theme_Count)].name[0] != '\0' ? 1 : 0;
	}
	return count;
}

/** Fetches them when it is time; the clock of themes_choose.sp calls it. */
void ThemePresets_Tick()
{
	float now = GetEngineTime();
	if (s_bPresetsBusy && now - s_flPresetsSent > THEME_PRESETS_LOST)
	{
		s_bPresetsBusy = false;
		s_flPresetsNext = 0.0;
		ThemeChoose_Again();
	}
	if (!s_bPresetsBusy && now >= s_flPresetsNext && g_bApi)
	{
		ThemePresets_Fetch();
	}
}

/** Asks the website for them now. False when it cannot be asked. */
bool ThemePresets_Fetch()
{
	if (!g_bApi)
	{
		s_flPresetsNext = 0.0;
		return false;
	}
	if (s_bPresetsBusy)
	{
		s_bPresetsAgain = true; // the answer on its way may be older than what we were told
		return true;
	}
	s_bPresetsBusy = true;
	s_bPresetsAgain = false;
	s_flPresetsSent = GetEngineTime();
	TitanAPI_Get("/themes/presets", null, ThemePresets_OnAnswer, ++s_iPresets);
	return true;
}

public void ThemePresets_OnAnswer(int httpStatus, JSON body, const char[] error, any data)
{
	if (data != s_iPresets || !s_bPresetsBusy)
	{
		return; // a late answer to one that was given up
	}
	s_bPresetsBusy = false;
	if (s_bPresetsAgain)
	{
		ThemePresets_Fetch();
		return;
	}
	if (httpStatus == 200 && body != null)
	{
		s_iPresetsFails = 0;
		s_flPresetsNext = GetEngineTime() + THEME_PRESETS_EVERY;
		ThemePresets_Take(view_as<JSONObject>(body));
	}
	else if (httpStatus == 404) // the website does not know them yet
	{
		s_flPresetsNext = GetEngineTime() + THEME_PRESETS_EVERY;
	}
	else
	{
		s_iPresetsFails++;
		float wait = 10.0 * float(1 << (s_iPresetsFails < 6 ? s_iPresetsFails - 1 : 5));
		s_flPresetsNext = GetEngineTime() + (wait < THEME_PRESETS_MAX ? wait : THEME_PRESETS_MAX);
		if (s_iPresetsFails == 1)
		{
			LogMessage("Theme: no presets from the website (HTTP %d, %s), using the %d from the last time", httpStatus, error, ThemePresets_Count());
		}
	}
	ThemeChoose_Again();
}

/** Puts a list of the website in place of ours, and on the disk when it was different. */
static void ThemePresets_Take(JSONObject body)
{
	JSONArray list = body.HasKey("presets") ? view_as<JSONArray>(body.Get("presets")) : null;
	if (list == null)
	{
		return;
	}
	int count = list.Length > THEME_PRESETS ? THEME_PRESETS : list.Length;
	int gone = 0, changed = 0;
	char names[THEME_PRESETS][16];
	for (int i = 0; i < count; i++)
	{
		JSONObject item = view_as<JSONObject>(list.Get(i));
		item.GetString("name", names[i], sizeof(names[]));
		delete item;
	}
	// The ones that are gone first: their places may be needed.
	for (int slot = THEME_PRESET; slot < THEME_PRESET + THEME_PRESETS; slot++)
	{
		int at = slot - view_as<int>(Theme_Count);
		bool there = g_ThemeOwn[at].name[0] == '\0';
		for (int i = 0; i < count && !there; i++)
		{
			there = StrEqual(names[i], g_ThemeOwn[at].name);
		}
		if (!there)
		{
			ThemeChoose_Forget(slot);
			g_ThemeOwn[at].name[0] = '\0';
			gone++;
		}
	}
	for (int i = 0; i < count; i++)
	{
		JSONObject item = view_as<JSONObject>(list.Get(i));
		changed += ThemePresets_TakeOne(item, names[i]) ? 1 : 0;
		delete item;
	}
	delete list;
	if (gone + changed == 0)
	{
		return;
	}
	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), THEME_PRESETS_FILE);
	if (!body.ToFile(path))
	{
		LogError("Theme: could not write %s, so without the website this server has no presets after a restart", path);
	}
	LogMessage("Theme: %d saved presets now (%d new or changed, %d gone)", ThemePresets_Count(), changed, gone);
	ThemeChoose_PresetsChanged();
}

/** One preset of the list. False when we have it like that already or it cannot be used. */
static bool ThemePresets_TakeOne(JSONObject item, const char[] name)
{
	for (int i = 0; name[i] != '\0'; i++)
	{
		if (name[i] < 'a' || name[i] > 'z')
		{
			return false;
		}
	}
	int slot = Look_PresetSlot(name);
	int known = Theme_ChoiceByName(name);
	if (name[0] == '\0' || (known != THEME_UNSET && known != slot))
	{
		return false; // the name of one of ours
	}
	int rev = ThemePresets_Int(item, "rev", 0);
	if (slot != -1 && g_ThemeOwn[slot - view_as<int>(Theme_Count)].rev == rev)
	{
		return false;
	}
	slot = slot == -1 ? Look_PresetSlot("") : slot;
	JSONObject from = item.HasKey("look") ? view_as<JSONObject>(item.Get("look")) : null;
	if (slot == -1 || from == null)
	{
		delete from;
		return false;
	}
	ThemeLook look;
	ThemePresets_FromJson(from, look);
	delete from;
	strcopy(look.name, sizeof(ThemeLook::name), name);
	item.GetString("title", look.title, sizeof(ThemeLook::title));
	TitanAPI_SanitizeRemoteText(look.title, sizeof(ThemeLook::title));
	look.rev = rev;
	Look_Put(view_as<ThemeId>(slot), look);
	return true;
}

static int ThemePresets_Int(JSONObject from, const char[] key, int other)
{
	return from.HasKey(key) ? from.GetInt(key) : other;
}

/** A look as the website writes it; Look_Put keeps what is wrong in it within bounds. */
static void ThemePresets_FromJson(JSONObject from, ThemeLook look)
{
	char hex[16];
	from.GetString("sky", look.sky, sizeof(ThemeLook::sky));
	from.GetString("colors", look.colors, sizeof(ThemeLook::colors));
	look.light = THEME_LIGHT_LOW + ThemePresets_Int(from, "light", 6) - 1;
	look.strength = ThemePresets_Int(from, "strength", 100);
	JSONObject fog = from.HasKey("fog") ? view_as<JSONObject>(from.Get("fog")) : null;
	if (fog != null)
	{
		fog.GetString("color", hex, sizeof(hex));
		Look_FromHex(hex, look.fogColor);
		fog.GetString("farColor", hex, sizeof(hex));
		Look_FromHex(hex, look.farColor);
		look.fogStart = float(ThemePresets_Int(fog, "start", 0));
		look.fogEnd = float(ThemePresets_Int(fog, "end", 3500));
		look.fogDensity = float(ThemePresets_Int(fog, "density", 0)) / 100.0;
		delete fog;
	}
	JSONObject weather = from.HasKey("weather") ? view_as<JSONObject>(from.Get("weather")) : null;
	if (weather != null)
	{
		for (int i = 0; i < THEME_AIRS; i++)
		{
			look.air[i] = ThemePresets_Int(weather, g_sLookAirKeys[i], 0);
		}
		delete weather;
	}
}

/** ... and written for it. The caller deletes it. */
static JSONObject ThemePresets_ToJson(ThemeLook look)
{
	char hex[16];
	JSONObject to = new JSONObject();
	to.SetString("sky", look.sky);
	to.SetString("colors", look.colors);
	to.SetInt("light", look.light - THEME_LIGHT_LOW + 1);
	to.SetInt("strength", look.strength);
	JSONObject fog = new JSONObject();
	Look_ToHex(look.fogColor, hex, sizeof(hex));
	fog.SetString("color", hex);
	Look_ToHex(look.farColor, hex, sizeof(hex));
	fog.SetString("farColor", hex);
	fog.SetInt("start", RoundToNearest(look.fogStart));
	fog.SetInt("end", RoundToNearest(look.fogEnd));
	fog.SetInt("density", RoundToNearest(look.fogDensity * 100.0));
	to.Set("fog", fog);
	delete fog;
	JSONObject weather = new JSONObject();
	for (int i = 0; i < THEME_AIRS; i++)
	{
		weather.SetInt(g_sLookAirKeys[i], look.air[i]);
	}
	to.Set("weather", weather);
	delete weather;
	return to;
}

// ---- what an admin does with them --------------------------------------------------

/** Asks for the name of a preset; their next line of chat is the answer and nobody else sees it. */
void ThemePresets_AskName(int client, ThemePost what, const char[] name)
{
	s_ePost[client] = what;
	strcopy(s_sPost[client], sizeof(s_sPost[]), name);
	if (GetFeatureStatus(FeatureType_Native, "TitanChat_CaptureInput") != FeatureStatus_Available
		|| !TitanChat_CaptureInput(client, ThemePresets_OnName, GetClientUserId(client), THEME_NAME_WAIT))
	{
		Seasonal_Reply(client, "A name cannot be typed here now. Finish what else asks for a line of chat, or use the website.");
		ThemePresets_Back(client);
		return;
	}
	Seasonal_Reply(client, "Type the %s in chat now, %d to %d letters. Nobody else sees it. \"cancel\" stops.",
		what == ThemePost_Rename ? "new name" : "name of the preset", THEME_NAME_LEAST, THEME_NAME_MOST);
}

public void ThemePresets_OnName(int client, const char[] text, any data)
{
	if (GetClientOfUserId(data) != client || !Seasonal_IsHuman(client))
	{
		return;
	}
	char title[64];
	strcopy(title, sizeof(title), text);
	TrimString(title);
	if (title[0] == '\0' || title[0] == '!' || title[0] == '/' || StrEqual(title, "cancel", false))
	{
		Seasonal_Reply(client, "No name, so nothing is saved.");
		ThemePresets_Back(client);
		return;
	}
	int length = strlen(title);
	if (length < THEME_NAME_LEAST || length > THEME_NAME_MOST)
	{
		Seasonal_Reply(client, "A name has %d to %d letters. Nothing is saved, try again.", THEME_NAME_LEAST, THEME_NAME_MOST);
		ThemePresets_Back(client);
		return;
	}
	char name[16];
	strcopy(name, sizeof(name), s_sPost[client]);
	ThemePresets_Send(client, s_ePost[client], name, title);
}

/** The menu they came from. */
static void ThemePresets_Back(int client)
{
	if (s_ePost[client] == ThemePost_New || s_ePost[client] == ThemePost_Change)
	{
		ThemeCustom_Show(client);
		return;
	}
	if (Theme_ChoiceByName(s_sPost[client]) == THEME_UNSET)
	{
		ThemeMenu_Show(client);
		return;
	}
	ThemeMenu_ShowWhere(client, s_sPost[client]);
}

/** Asks the website to do it. `name`: the preset or theme it is about, "" for a new one; `title`: the name for people. */
void ThemePresets_Send(int client, ThemePost what, const char[] name, const char[] title)
{
	char steamId[32];
	float now = GetEngineTime();
	if (s_flPost[client] != 0.0 && now - s_flPost[client] < THEME_PRESETS_LOST)
	{
		Seasonal_Reply(client, "One moment, the website is still busy with the last one.");
		return;
	}
	if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Seasonal_Reply(client, "The website cannot be reached now, so nothing is saved. Your mix is still here.");
		return;
	}
	char known[16];
	strcopy(known, sizeof(known), name);
	s_ePost[client] = what;
	strcopy(s_sPost[client], sizeof(s_sPost[]), known);
	s_flPost[client] = now;

	JSONObject body = new JSONObject();
	body.SetString("steamId", steamId);
	if (what == ThemePost_Every)
	{
		body.SetString("theme", known);
	}
	else if (what != ThemePost_New && what != ThemePost_Copy)
	{
		body.SetString("name", known);
	}
	if (title[0] != '\0')
	{
		body.SetString("title", title);
	}
	if (what == ThemePost_New || what == ThemePost_Change || what == ThemePost_Copy)
	{
		ThemeLook look;
		if (what == ThemePost_Copy)
		{
			Look_Of(Theme_ByName(known), look);
		}
		else
		{
			ThemeCustom_Look(client, look);
		}
		Look_Clamp(look);
		JSONObject json = ThemePresets_ToJson(look);
		body.Set("look", json);
		delete json;
	}
	TitanAPI_Post(what == ThemePost_Every ? "/themes/every" : what == ThemePost_Delete ? "/themes/presets/delete" : "/themes/presets/save",
		body, ThemePresets_OnSent, GetClientUserId(client));
	delete body;
}

public void ThemePresets_OnSent(int httpStatus, JSON body, const char[] error, any data)
{
	int client = GetClientOfUserId(data);
	JSONObject answer = view_as<JSONObject>(body);
	bool done = httpStatus >= 200 && httpStatus < 300 && answer != null;
	if (done && answer.HasKey("presets"))
	{
		// A list that is on its way to us may be from before this change.
		s_iPresets++;
		s_bPresetsBusy = false;
		s_flPresetsNext = GetEngineTime() + THEME_PRESETS_EVERY;
		ThemePresets_Take(answer);
		ThemeChoose_Again();
	}
	if (client == 0 || s_flPost[client] == 0.0)
	{
		return;
	}
	s_flPost[client] = 0.0;
	if (!done)
	{
		char why[192];
		ThemePresets_Error(httpStatus, answer, why, sizeof(why));
		Seasonal_Reply(client, "Nothing changed: %s", why);
		LogMessage("Theme: the website did not do it (HTTP %d, %s)", httpStatus, error);
		ThemePresets_Back(client);
		return;
	}
	char name[16], title[32];
	if (s_ePost[client] == ThemePost_Every)
	{
		int servers = ThemePresets_Int(answer, "servers", 0);
		Theme_ChoiceTitle(Theme_ChoiceByName(s_sPost[client]), title, sizeof(title));
		Seasonal_Reply(client, "%s: on its way to %d servers. They change within a minute.", title, servers);
		return;
	}
	if (s_ePost[client] == ThemePost_Delete)
	{
		Seasonal_Reply(client, "The preset is deleted on every server.");
		ThemeMenu_Show(client);
		return;
	}
	answer.GetString("saved", name, sizeof(name));
	Theme_ChoiceTitle(Theme_ChoiceByName(name), title, sizeof(title));
	Seasonal_Reply(client, "%s is saved, every server has it in a minute.", title);
	if (s_ePost[client] == ThemePost_New || s_ePost[client] == ThemePost_Change)
	{
		ThemeCustom_SavedAs(client, name);
	}
	ThemeMenu_ShowWhere(client, name);
}

/** What to tell them when the website said no. */
static void ThemePresets_Error(int httpStatus, JSONObject answer, char[] why, int maxlen)
{
	strcopy(why, maxlen, httpStatus == 403 ? "you may not do that on every server." : "the website did not answer. Try again in a minute.");
	if (answer == null || !answer.HasKey("error"))
	{
		return;
	}
	JSONObject error = view_as<JSONObject>(answer.Get("error"));
	if (error != null && error.HasKey("message"))
	{
		error.GetString("message", why, maxlen);
		TitanAPI_SanitizeRemoteText(why, maxlen);
	}
	delete error;
}
