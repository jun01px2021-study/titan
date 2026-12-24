// titan-effects: entrance themes (#303). The sound of a player's Entrance Theme
// item plays for the server when they join. titan-players asks for it right
// after its "joined from" line (connect.sp), which a map change does not print,
// so a theme never plays again for somebody who was already here.
//
// Heard by every player who has Custom Item Sounds and Entrance Themes on, at
// their own volume. Themes never overlap: a second one waits for the first, or
// is left out when it would come too late to go with its player.

/** One theme per player in this time, so leaving and joining again is quiet. */
#define ENTRANCE_COOLDOWN 120.0
/** Longest wait for the themes before this one. */
#define ENTRANCE_WAIT_MAX 15.0
/** Of the listener's own volume: the whole server hears it, unasked. */
#define ENTRANCE_VOLUME 0.6

/** Account id -> engine time of their last theme. */
static StringMap s_hEntrancePlayed;
static float s_fEntranceFreeAt;

void Entrance_Init()
{
	s_hEntrancePlayed = new StringMap();
}

void Entrance_OnMapStart()
{
	s_fEntranceFreeAt = 0.0;
}

/** Plays the client's theme, now or after the one that is playing. */
bool Entrance_Play(int client)
{
	if (g_sEntranceTheme[client][0] == '\0')
	{
		return false;
	}
	int account = GetSteamAccountID(client);
	if (account == 0)
	{
		return false;
	}
	char key[16];
	IntToString(account, key, sizeof(key));
	float now = GetEngineTime();
	float last;
	if (s_hEntrancePlayed.GetValue(key, last) && now - last < ENTRANCE_COOLDOWN)
	{
		return false;
	}
	float wait = s_fEntranceFreeAt - now;
	if (wait > ENTRANCE_WAIT_MAX)
	{
		return false;
	}
	s_hEntrancePlayed.SetValue(key, now);
	if (wait <= 0.0)
	{
		s_fEntranceFreeAt = now + g_fEntranceThemeLength[client];
		Entrance_Emit(client);
		return true;
	}
	s_fEntranceFreeAt += g_fEntranceThemeLength[client];
	CreateTimer(wait, Timer_Entrance, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	return true;
}

public Action Timer_Entrance(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && Effects_IsHuman(client))
	{
		Entrance_Emit(client);
	}
	return Plugin_Stop;
}

static void Entrance_Emit(int client)
{
	if (g_sEntranceTheme[client][0] == '\0')
	{
		return; // taken off while it waited
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Effects_IsHuman(i) && g_Settings[i].entranceThemes)
		{
			Sound_ToClient(g_sEntranceTheme[client], i, "", ENTRANCE_VOLUME);
		}
	}
}
