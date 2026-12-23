// titan-cosmetics: which custom taunts a player owns. The account snapshot has
// only the number of Taunt items ("inventory.byType"), so the list is read from
// GET /players/<id>/inventory?type=Taunt when a player joins with at least one,
// and again when that number changes (bought, sold, traded).

#define CT_ITEM_TYPE "Taunt"
/** Seconds after which a list is read again when a player asks for more than it has. */
#define CT_STALE 30.0
/** Seconds between two tries after a read that failed. */
#define CT_RETRY 5.0
/** A read without an answer after this long is given up (titan-api was reloaded). */
#define CT_TIMEOUT 40.0
/** Longest name of a particle system. */
#define CT_EFFECT_LEN 64

static bool s_bOwns[MAXPLAYERS + 1][CT_MAX];
/** The Unusual effect of the player's copy (#1727), its particle system; "" without one. */
static char s_sEffect[MAXPLAYERS + 1][CT_MAX][CT_EFFECT_LEN];
static bool s_bKnown[MAXPLAYERS + 1];
static bool s_bReading[MAXPLAYERS + 1];
/** The number changed during a read: read once more after it. */
static bool s_bAgain[MAXPLAYERS + 1];
static int s_iCount[MAXPLAYERS + 1];
static float s_fAsked[MAXPLAYERS + 1];

void TauntOwned_Reset(int client)
{
	TauntOwned_Clear(client);
	s_bKnown[client] = false;
	s_bReading[client] = false;
	s_bAgain[client] = false;
	s_iCount[client] = 0;
	s_fAsked[client] = -CT_TIMEOUT;
}

static void TauntOwned_Clear(int client)
{
	for (int i = 0; i < CT_MAX; i++)
	{
		s_bOwns[client][i] = false;
		s_sEffect[client][i][0] = '\0';
	}
}

/** False while the list is not loaded: "does not own it" is only sure when this is true. */
bool TauntOwned_Known(int client)
{
	return s_bKnown[client];
}

bool TauntOwned_Has(int client, int taunt)
{
	return s_bOwns[client][taunt];
}

/** The effect of the player's Unusual copy of the taunt, or "". */
void TauntOwned_Effect(int client, int taunt, char[] effect, int maxlen)
{
	strcopy(effect, maxlen, s_sEffect[client][taunt]);
}

/** The account was loaded or changed: read the list when the number of taunts is new. */
void TauntOwned_Check(int client)
{
	if (!g_bApi || !Cosmetics_IsHuman(client) || !TitanAPI_IsPlayerLoaded(client))
	{
		return;
	}
	int count = 0;
	TitanAPI_GetInt(client, "inventory.byType." ... CT_ITEM_TYPE, count);
	if (count == 0 && !TitanAPI_IsPlayerFromCache(client))
	{
		// Owns none: no read needed.
		TauntOwned_Clear(client);
		s_bKnown[client] = true;
		s_iCount[client] = 0;
		s_bAgain[client] = s_bReading[client];
		return;
	}
	if (s_bKnown[client] && count == s_iCount[client])
	{
		return;
	}
	s_iCount[client] = count;
	TauntOwned_Read(client);
}

/** A player asks for a taunt they do not have: read an old list again. */
void TauntOwned_Refresh(int client)
{
	float wait = s_bKnown[client] ? CT_STALE : CT_RETRY;
	if (GetEngineTime() - s_fAsked[client] >= wait)
	{
		TauntOwned_Read(client);
	}
}

static void TauntOwned_Read(int client)
{
	if (s_bReading[client] && GetEngineTime() - s_fAsked[client] < CT_TIMEOUT)
	{
		s_bAgain[client] = true;
		return;
	}
	char steamId[24];
	if (!g_bApi || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		return;
	}
	s_bReading[client] = true;
	s_bAgain[client] = false;
	s_fAsked[client] = GetEngineTime();
	char path[64];
	FormatEx(path, sizeof(path), "/players/%s/inventory", steamId);
	StringMap query = new StringMap();
	query.SetString("page", "1");
	query.SetString("limit", "200");
	query.SetString("type", CT_ITEM_TYPE);
	TitanAPI_Get(path, query, TauntOwned_OnList, GetClientUserId(client));
	delete query;
}

public void TauntOwned_OnList(int httpStatus, JSON body, const char[] error, any data)
{
	int client = GetClientOfUserId(data);
	if (client == 0)
	{
		return;
	}
	s_bReading[client] = false;
	JSONArray items = httpStatus == 200 && body != null
		? view_as<JSONArray>(view_as<JSONObject>(body).Get("items")) : null;
	if (items == null)
	{
		// The list from before stays. The next try reads again.
		LogMessage("custom taunts: could not read the taunts of %L (status %d %s)", client, httpStatus, error);
		return;
	}
	TauntOwned_Clear(client);
	char slug[CT_SLUG_LEN];
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		if (item.GetString("function", slug, sizeof(slug)))
		{
			int taunt = CustomTaunts_BySlug(slug);
			if (taunt != -1)
			{
				s_bOwns[client][taunt] = true;
				// Only an Unusual copy has the field.
				if (item.HasKey("tauntSystem"))
				{
					item.GetString("tauntSystem", s_sEffect[client][taunt], sizeof(s_sEffect[][]));
				}
			}
		}
		delete item;
	}
	delete items;
	s_bKnown[client] = true;
	if (s_bAgain[client])
	{
		TauntOwned_Read(client);
	}
}
