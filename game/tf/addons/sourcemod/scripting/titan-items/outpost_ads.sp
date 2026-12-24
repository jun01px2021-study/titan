// titan-items: trade ads in chat (#1372). Every few minutes one open Outpost
// listing is read out to the players of this server:
//
//   <name> has <items>, wants <items>. Type !trade to see it.
//
// The website picks it (POST /outpost/ad): every player with a listing takes
// turns, also when they are offline or on another server. Titan+ traders come
// first and again after titan_items_ad_player_gap, the others after twice that;
// titan_items_ad_gap keeps the ads of a server apart. This file keeps the waits
// and shows the line, with the name loadout the website draws. The "Trade Ads"
// setting turns both off for a player: seeing ads and having theirs shown. The
// last ad is what `!trade` opens (outpost_details.sp).

#define OUTPOST_AD_ROUTE "/outpost/ad"
#define OUTPOST_AD_TICK 30.0
/** After the plugin loads: time for players to join. */
#define OUTPOST_AD_FIRST 120
/** The next try when nobody was due or the website did not answer. */
#define OUTPOST_AD_RETRY 120
/** An answer that takes longer is not waited for. */
#define OUTPOST_AD_ANSWER 60
/** Without Titan+ a trader waits this many times the player gap. */
#define OUTPOST_AD_FREE_GAPS 2
/** Traders one question can leave out (OutpostAdBody). */
#define OUTPOST_AD_SKIP_MAX 100
/** Longest texts: the website already cut them to the line, these are the safety net. */
#define OUTPOST_AD_HAS_BYTES 60
#define OUTPOST_AD_WANTS_BYTES 36
/** Room for a name loadout before it is cut to the line. */
#define OUTPOST_AD_STYLED_LEN 512
/** Bytes a line has for text: its end and the first colour code are not. */
#define OUTPOST_AD_LINE_BYTES (TITAN_CHAT_PRINT_BYTES - 2)

static ConVar g_cvAdGap;
static ConVar g_cvAdPlayerGap;
/** SteamID64 -> when that trader's listings may be shown here again. */
static StringMap g_hAdNext;
static int g_iServerAdNext;
static int g_iAdAskedAt;
static char g_sLastAd[OUTPOST_REF_LEN];
static char g_sLastAdTrader[24];

void OutpostAds_Init()
{
	g_cvAdGap = CreateConVar("titan_items_ad_gap", "300", "Seconds between two trade ads in chat (0 = no trade ads).", _, true, 0.0, true, 86400.0);
	g_cvAdPlayerGap = CreateConVar("titan_items_ad_player_gap", "1800", "Seconds between two trade ads of the same Titan+ player; twice that for other players.", _, true, 60.0, true, 86400.0);
	g_hAdNext = new StringMap();
	g_iServerAdNext = GetTime() + OUTPOST_AD_FIRST;
	CreateTimer(OUTPOST_AD_TICK, Timer_OutpostAds, _, TIMER_REPEAT);
}

/** Forgets the traders whose wait is over. */
void OutpostAds_OnMapStart()
{
	int now = GetTime();
	StringMapSnapshot traders = g_hAdNext.Snapshot();
	char steamId[24];
	for (int i = 0; i < traders.Length; i++)
	{
		int next;
		traders.GetKey(i, steamId, sizeof(steamId));
		if (g_hAdNext.GetValue(steamId, next) && next <= now)
		{
			g_hAdNext.Remove(steamId);
		}
	}
	delete traders;
}

/** "tf2/<id>" of the last ad in this server's chat; false before the first. */
bool OutpostAds_Last(char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sLastAd);
	return g_sLastAd[0] != '\0';
}

static bool OutpostAds_Wanted(int client)
{
	int on;
	return !(g_bApi && TitanAPI_GetSetting(client, "tradeAds", on) && on == 0);
}

static bool OutpostAds_Gagged(int client)
{
	return GetFeatureStatus(FeatureType_Native, "BaseComm_IsClientGagged") == FeatureStatus_Available
		&& BaseComm_IsClientGagged(client);
}

public Action Timer_OutpostAds(Handle timer)
{
	int now = GetTime();
	if (!g_bApi || g_cvAdGap.IntValue <= 0 || now < g_iServerAdNext || !TitanAPI_IsOnline()
		|| now - g_iAdAskedAt < OUTPOST_AD_ANSWER
		|| GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available)
	{
		return Plugin_Continue;
	}
	int readers;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Items_IsHuman(client) && OutpostAds_Wanted(client))
		{
			readers++;
		}
	}
	if (readers == 0)
	{
		return Plugin_Continue;
	}
	char fixed[TITAN_CHAT_LINE_BYTES];
	OutpostAds_Text("", "", fixed, sizeof(fixed));
	JSONObject body = new JSONObject();
	JSONArray skip = OutpostAds_Skip(now);
	body.Set("skip", skip);
	body.SetString("last", g_sLastAdTrader);
	body.SetInt("room", OUTPOST_AD_LINE_BYTES - strlen(fixed));
	g_iAdAskedAt = now;
	TitanAPI_Post(OUTPOST_AD_ROUTE, body, OutpostAds_OnAd);
	delete skip;
	delete body;
	return Plugin_Continue;
}

/** Traders not to show now: their wait is not over, or they are gagged here. */
static JSONArray OutpostAds_Skip(int now)
{
	JSONArray skip = new JSONArray();
	char steamId[24];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Items_IsHuman(client) && OutpostAds_Gagged(client) && TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
		{
			skip.PushString(steamId);
		}
	}
	StringMapSnapshot traders = g_hAdNext.Snapshot();
	for (int i = 0; i < traders.Length && skip.Length < OUTPOST_AD_SKIP_MAX; i++)
	{
		int next;
		traders.GetKey(i, steamId, sizeof(steamId));
		if (g_hAdNext.GetValue(steamId, next) && next > now)
		{
			skip.PushString(steamId);
		}
	}
	delete traders;
	return skip;
}

public void OutpostAds_OnAd(int status, JSON body, const char[] error, any data)
{
	g_iAdAskedAt = 0;
	int now = GetTime();
	if (now < g_iServerAdNext) // a late answer: another ad was shown since
	{
		return;
	}
	g_iServerAdNext = now + OUTPOST_AD_RETRY;
	if (status != 200 || body == null || view_as<JSONObject>(body).IsNull("ad"))
	{
		return;
	}
	JSONObject listing = view_as<JSONObject>(view_as<JSONObject>(body).Get("ad"));
	if (listing == null)
	{
		return;
	}
	char steamId[24], name[MAX_NAME_LENGTH];
	JSONObject trader = view_as<JSONObject>(listing.Get("trader"));
	if (trader != null)
	{
		trader.GetString("steamId", steamId, sizeof(steamId));
		trader.GetString("name", name, sizeof(name));
		delete trader;
	}
	bool plus = listing.GetBool("plus");
	if (steamId[0] != '\0')
	{
		OutpostAds_Show(listing, steamId, name, plus);
		int gap = g_cvAdPlayerGap.IntValue;
		g_hAdNext.SetValue(steamId, now + (plus ? gap : gap * OUTPOST_AD_FREE_GAPS));
		strcopy(g_sLastAdTrader, sizeof(g_sLastAdTrader), steamId);
		g_iServerAdNext = now + g_cvAdGap.IntValue;
	}
	delete listing;
}

/** Everything of the line after the name. */
static void OutpostAds_Text(const char[] has, const char[] wants, char[] out, int maxlen)
{
	Format(out, maxlen, "%s has %s%s%s, wants %s%s%s. Type %s!trade%s to see it.",
		C_WHITE, C_GREEN2, has, C_WHITE, C_BLUE, wants, C_WHITE, C_GREEN2, C_WHITE);
}

/** `text` without its colour codes; returns how many it had. */
static int OutpostAds_Plain(const char[] text, char[] out, int maxlen)
{
	int codes, length;
	for (int i = 0; text[i] != '\0' && length < maxlen - 1; i++)
	{
		int code = Titan_ColorCodeBytes(text, i);
		if (code > 0)
		{
			codes++;
			i += code - 1;
			continue;
		}
		out[length++] = text[i];
	}
	out[length] = '\0';
	return codes;
}

static void OutpostAds_Show(JSONObject listing, const char[] steamId, char[] name, bool plus)
{
	Outpost_Ref(listing, g_sLastAd, sizeof(g_sLastAd));
	char has[OUTPOST_TEXT_LEN], wants[OUTPOST_TEXT_LEN], ad[TITAN_CHAT_LINE_BYTES];
	listing.GetString("has", has, sizeof(has));
	listing.GetString("wants", wants, sizeof(wants));
	Outpost_Clean(has, sizeof(has), OUTPOST_AD_HAS_BYTES);
	Outpost_Clean(wants, sizeof(wants), OUTPOST_AD_WANTS_BYTES);
	OutpostAds_Text(has, wants, ad, sizeof(ad));

	// The name loadout first loses the colours seen least, and only a name whose
	// letters do not fit either is the plain one.
	char line[OUTPOST_AD_STYLED_LEN], letters[OUTPOST_AD_STYLED_LEN], kept[OUTPOST_AD_STYLED_LEN];
	int room = OUTPOST_AD_LINE_BYTES - strlen(ad);
	listing.GetString("styledName", line, sizeof(line));
	OutpostAds_Plain(line, letters, sizeof(letters));
	Titan_FitStyled(line, room + 1);
	int colours = OutpostAds_Plain(line, kept, sizeof(kept));
	if (line[0] == '\0' || !StrEqual(letters, kept))
	{
		colours = 0;
		Outpost_Clean(name, MAX_NAME_LENGTH, room - strlen(C_TITANGREY));
		Format(line, sizeof(line), "%s%s", C_TITANGREY, name);
	}
	StrCat(line, sizeof(line), ad);

	int readers = OutpostAds_Print(listing, line);
	OutpostAds_Plain(line, kept, sizeof(kept));
	LogMessage("Trade ad: %s of %s (%s, %s) to %d players, %d name colours, %d bytes: %s", g_sLastAd, steamId,
		TitanAPI_FindClientBySteamId64(steamId) > 0 ? "on this server" : "not on this server",
		plus ? "Titan+" : "no Titan+", readers, colours, strlen(line), kept);
}

/** The line to everyone who wants ads and has no block with the trader; returns how many. */
static int OutpostAds_Print(JSONObject listing, const char[] line)
{
	StringMap hidden = new StringMap();
	char steamId[24];
	JSONArray blocked = view_as<JSONArray>(listing.Get("hideFrom"));
	for (int i = 0; blocked != null && i < blocked.Length; i++)
	{
		blocked.GetString(i, steamId, sizeof(steamId));
		hidden.SetValue(steamId, true);
	}
	delete blocked;
	int readers;
	bool found;
	for (int viewer = 1; viewer <= MaxClients; viewer++)
	{
		if (Items_IsHuman(viewer) && OutpostAds_Wanted(viewer)
			&& !(TitanAPI_GetSteamId64(viewer, steamId, sizeof(steamId)) && hidden.GetValue(steamId, found)))
		{
			Titan_PrintLine(viewer, "\x01", line);
			readers++;
		}
	}
	delete hidden;
	return readers;
}
