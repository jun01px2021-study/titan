// titan-saysounds: which sounds a player owns. The account snapshot has only the
// number of Say Sound items ("inventory.byType"), so the list itself is read from
// GET /players/<id>/inventory?type=Say Sound when a player joins with at least
// one, and again when that number changes (bought, sold, traded).

/** Seconds after which a list is read again when a player asks for more than it has. */
#define OWNED_STALE 30.0
/** Seconds between two tries after a read that failed. */
#define OWNED_RETRY 5.0
/** A read without an answer after this long is given up (titan-api was reloaded). */
#define OWNED_TIMEOUT 40.0

static bool s_bOwns[MAXPLAYERS + 1][SAY_SOUND_MAX];
static bool s_bKnown[MAXPLAYERS + 1];
static bool s_bReading[MAXPLAYERS + 1];
/** The number changed during a read: read once more after it. */
static bool s_bAgain[MAXPLAYERS + 1];
static int s_iCount[MAXPLAYERS + 1];
static float s_fAsked[MAXPLAYERS + 1];

void Owned_Reset(int client)
{
	Owned_Clear(client);
	s_bKnown[client] = false;
	s_bReading[client] = false;
	s_bAgain[client] = false;
	s_iCount[client] = 0;
	s_fAsked[client] = -OWNED_TIMEOUT;
}

static void Owned_Clear(int client)
{
	for (int i = 0; i < SAY_SOUND_MAX; i++)
	{
		s_bOwns[client][i] = false;
	}
}

/** False while the list is not loaded: "does not own it" is only sure when this is true. */
bool Owned_Known(int client)
{
	return s_bKnown[client];
}

bool Owned_Has(int client, int sound)
{
	return s_bOwns[client][sound];
}

/** The account was loaded or changed: read the list when the number of sounds is new. */
void Owned_Check(int client)
{
	if (!g_bApi || !Say_IsHuman(client) || !TitanAPI_IsPlayerLoaded(client))
	{
		return;
	}
	int count = 0;
	TitanAPI_GetInt(client, "inventory.byType." ... SAY_ITEM_TYPE, count);
	if (count == 0 && !TitanAPI_IsPlayerFromCache(client))
	{
		// Owns none: no read needed.
		Owned_Clear(client);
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
	Owned_Read(client);
}

/** A player asks for a sound they do not have, or opens the menu: read an old list again. */
void Owned_Refresh(int client)
{
	float wait = s_bKnown[client] ? OWNED_STALE : OWNED_RETRY;
	if (GetEngineTime() - s_fAsked[client] >= wait)
	{
		Owned_Read(client);
	}
}

static void Owned_Read(int client)
{
	if (s_bReading[client] && GetEngineTime() - s_fAsked[client] < OWNED_TIMEOUT)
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
	query.SetString("type", SAY_ITEM_TYPE);
	TitanAPI_Get(path, query, Owned_OnList, GetClientUserId(client));
	delete query;
}

public void Owned_OnList(int httpStatus, JSON body, const char[] error, any data)
{
	int client = GetClientOfUserId(data);
	if (client == 0)
	{
		return;
	}
	s_bReading[client] = false;
	if (httpStatus != 200 || body == null)
	{
		// The list from before stays. The next sound or menu tries again.
		LogMessage("owned: could not read the say sounds of %L (status %d %s)", client, httpStatus, error);
		return;
	}
	JSONArray items = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	if (items == null)
	{
		LogMessage("owned: the answer for %L has no items", client);
		return;
	}
	Owned_Clear(client);
	char slug[SAY_SLUG_LEN];
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		if (item.GetString("function", slug, sizeof(slug)))
		{
			int sound = Sounds_BySlug(slug);
			if (sound != -1)
			{
				s_bOwns[client][sound] = true;
			}
		}
		delete item;
	}
	delete items;
	s_bKnown[client] = true;
	if (s_bAgain[client])
	{
		Owned_Read(client);
	}
}
