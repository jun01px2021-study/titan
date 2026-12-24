// titan-saysounds: a word was typed or picked in !sounds. Checks, in this order:
// a gag, a sound ban, the item (titan_saysounds_must_own), the limit per round,
// the time between sounds. Then everyone with the setting saySounds on hears it.

/** Sounds played this round by Steam account, so leaving and joining again keeps the count. */
static StringMap s_Played;
/** Who was told on this map that they do not own a sound: "<player>:<sound>" (#1972). */
static StringMap s_Told;
static float s_fLast[MAXPLAYERS + 1];
static float s_fLastAny;
static bool s_bToldLimit[MAXPLAYERS + 1];
static bool s_bToldBan[MAXPLAYERS + 1];
static bool s_bToldLoading[MAXPLAYERS + 1];

void Play_Init()
{
	s_Played = new StringMap();
	s_Told = new StringMap();
	s_fLastAny = -600.0;
	for (int client = 1; client <= MaxClients; client++)
	{
		Play_ResetClient(client);
	}
}

void Play_ResetClient(int client)
{
	s_fLast[client] = -600.0;
	s_bToldLimit[client] = false;
	s_bToldBan[client] = false;
	s_bToldLoading[client] = false;
}

/** A new round or map, or staff reset everyone. */
void Play_ResetCounts()
{
	s_Played.Clear();
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bToldLimit[client] = false;
	}
}

/** A new map: "you do not own it" may be told again. */
void Play_ResetTold()
{
	s_Told.Clear();
}

/** Staff gave one player their sounds back. */
void Play_ResetCount(int client)
{
	char key[16];
	Play_Key(client, key, sizeof(key));
	s_Played.Remove(key);
	s_bToldLimit[client] = false;
}

static void Play_Key(int client, char[] key, int maxlen)
{
	int account = GetSteamAccountID(client);
	if (account != 0)
	{
		IntToString(account, key, maxlen);
		return;
	}
	// Steam has not confirmed the player yet: count by connection.
	FormatEx(key, maxlen, "u%d", GetClientUserId(client));
}

/** Can this player play the sound now, apart from bans, limits and time? */
bool Play_MayUse(int client, int sound)
{
	return !g_cvMustOwn.BoolValue || (Owned_Known(client) && Owned_Has(client, sound));
}

/** `picked`: they chose it in !sounds, so they always get an answer. */
void Play_Try(int client, int sound, bool picked = false)
{
	if (GetFeatureStatus(FeatureType_Native, "BaseComm_IsClientGagged") == FeatureStatus_Available
		&& BaseComm_IsClientGagged(client))
	{
		Play_LogRefused(client, sound, "gagged");
		return;
	}
	if (Staff_IsBanned(client))
	{
		if (!s_bToldBan[client])
		{
			s_bToldBan[client] = true;
			Titan_PrintToChat(client, "Staff turned off say sounds for you.");
		}
		Play_LogRefused(client, sound, "sound ban");
		return;
	}
	if (!Play_MayUse(client, sound))
	{
		Play_RefuseUnowned(client, sound, picked);
		return;
	}
	char key[16];
	Play_Key(client, key, sizeof(key));
	int played = 0;
	s_Played.GetValue(key, played);
	int limit = Play_Limit(client);
	if (limit > 0 && played >= limit)
	{
		if (!s_bToldLimit[client])
		{
			s_bToldLimit[client] = true;
			Titan_PrintToChat(client, "You played your %d say sounds of this round. You get new ones next round.", limit);
		}
		Play_LogRefused(client, sound, "round limit");
		return;
	}
	float now = GetEngineTime();
	if (now - s_fLast[client] < g_cvGap.FloatValue || now - s_fLastAny < g_cvGapAll.FloatValue)
	{
		Play_LogRefused(client, sound, "too soon");
		return;
	}
	s_fLast[client] = now;
	s_fLastAny = now;
	s_Played.SetValue(key, played + 1);
	Play_Everyone(client, sound);
}

static int Play_Limit(int client)
{
	if (g_cvUnlimited.BoolValue)
	{
		return 0;
	}
	return CheckCommandAccess(client, "titan_saysounds_staff", ADMFLAG_GENERIC)
		? g_cvStaffLimit.IntValue : g_cvLimit.IntValue;
}

static void Play_Everyone(int client, int sound)
{
	char clip[PLATFORM_MAX_PATH], name[TITAN_CHAT_NAME_BYTES];
	Sounds_RandomClip(sound, clip, sizeof(clip));
	TitanChat_StyledName(client, name, sizeof(name));
	int hear[MAXPLAYERS];
	int total = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Say_IsHuman(i) || !Play_SettingOn(i, "saySounds"))
		{
			continue;
		}
		hear[total++] = i;
		if (Play_SettingOn(i, "saySoundsChat"))
		{
			Titan_PrintNamed(i, "\x01%s played the say sound %s%s", name, TITAN_COLOR_GOLD, g_sName[sound]);
		}
	}
	if (total > 0)
	{
		EmitSound(hear, total, clip);
	}
	LogMessage("played: \"%L\" %s to %d players (%s)", client, g_sSlug[sound], total, g_cvMustOwn.BoolValue ? "owned" : "must own is off");
}

/** An account setting that is on unless the player turned it off. */
static bool Play_SettingOn(int client, const char[] key)
{
	int value = 1;
	if (g_bApi && TitanAPI_GetSetting(client, key, value))
	{
		return value != 0;
	}
	return true;
}

static void Play_RefuseUnowned(int client, int sound, bool picked)
{
	if (!Owned_Known(client))
	{
		if (picked || !s_bToldLoading[client])
		{
			s_bToldLoading[client] = true;
			Titan_PrintToChat(client, "Your say sounds are still loading. Try again in a moment.");
		}
		Play_LogRefused(client, sound, "items not loaded");
		Owned_Refresh(client);
		return;
	}
	char player[16], key[32];
	Play_Key(client, player, sizeof(player));
	FormatEx(key, sizeof(key), "%s:%d", player, sound);
	// Only the first time on this map: a word like "no" is also just chat.
	bool first = s_Told.SetValue(key, true, false);
	if (!first && !picked)
	{
		Play_LogRefused(client, sound, "not owned");
		Owned_Refresh(client);
		return;
	}
	char itemRef[32], cost[24];
	int price;
	if (Say_FindItem(sound, itemRef, sizeof(itemRef), price))
	{
		Titan_FormatCredits(price, cost, sizeof(cost));
		Titan_PrintToChat(client, "You don't own the say sound %s%s%s. It costs %s in credits. Type %s!sounds %s%s to buy it.",
			TITAN_COLOR_GOLD, g_sName[sound], TITAN_COLOR_DEFAULT, cost,
			TITAN_COLOR_GOLD, g_sWord[sound], TITAN_COLOR_DEFAULT);
		Play_LogRefused(client, sound, "not owned, told the price and !sounds");
	}
	else
	{
		Titan_PrintToChat(client, "You don't own the say sound %s%s%s, and the shop does not have it right now.",
			TITAN_COLOR_GOLD, g_sName[sound], TITAN_COLOR_DEFAULT);
		Play_LogRefused(client, sound, "not owned, not in the shop");
	}
	Owned_Refresh(client);
}

static void Play_LogRefused(int client, int sound, const char[] reason)
{
	LogMessage("refused: \"%L\" %s (%s)", client, g_sSlug[sound], reason);
}
