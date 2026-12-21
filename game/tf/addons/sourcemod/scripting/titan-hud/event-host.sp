// titan-hud: the Event host role over the head (#836). Event host is no title a
// player owns or wears (no chat title): it marks the host of an approved event,
// only while that event runs and only on the server set for it. The bootstrap
// section `eventhosts` lists the hosts of this server's events that run now or
// start within 15 minutes, with start and end (unix seconds); it refreshes
// every 5 minutes, so a cancelled event or a new host drops off then.
// - Each second every player is checked against the list: a listed host whose
//   event runs now gets "Event host" over their head in place of their worn
//   title (overhead.sp), in the role's blue; at the end, on a cancel, a host
//   change or when they leave it goes.
// - One log line when the role goes on and one when it comes off, with the
//   reason (proof for #836).

#define EVENT_HOSTS_MAX     8
#define EVENT_HOST_TICK     1.0
#define EVENT_HOST_TEXT     "Event host"

char g_sEventHostSteam[EVENT_HOSTS_MAX][24];
char g_sEventHostEvent[EVENT_HOSTS_MAX][32];
int g_iEventHostStart[EVENT_HOSTS_MAX];
int g_iEventHostEnd[EVENT_HOSTS_MAX];
int g_iEventHosts;
/** The event `client` is shown as host of now, "" when none. */
char g_sEventHostOf[MAXPLAYERS + 1][32];

/** `client` wears the Event host role now. */
bool EventHost_Is(int client)
{
	return g_sEventHostOf[client][0] != '\0';
}

/** The role's colour: the blue the Event host title had (7DB4E6). */
void EventHost_Rgb(int rgb[3])
{
	rgb[0] = 0x7D;
	rgb[1] = 0xB4;
	rgb[2] = 0xE6;
}

/** Re-read the `eventhosts` section (bootstrap load, map start, late load). */
void EventHost_Load()
{
	g_iEventHosts = 0;
	JSONArray hosts = g_bApi ? view_as<JSONArray>(TitanAPI_GetServerJSON("eventhosts.hosts")) : null;
	for (int i = 0; hosts != null && i < hosts.Length && g_iEventHosts < EVENT_HOSTS_MAX; i++)
	{
		JSONObject host = view_as<JSONObject>(hosts.Get(i));
		if (host == null)
		{
			continue;
		}
		int n = g_iEventHosts;
		if (host.GetString("steamId", g_sEventHostSteam[n], sizeof(g_sEventHostSteam[]))
			&& host.GetString("eventId", g_sEventHostEvent[n], sizeof(g_sEventHostEvent[])))
		{
			g_iEventHostStart[n] = host.GetInt("startAt");
			g_iEventHostEnd[n] = host.GetInt("endAt");
			g_iEventHosts++;
		}
		delete host;
	}
	delete hosts;
	EventHost_CheckAll();
}

public Action Timer_EventHost(Handle timer)
{
	EventHost_CheckAll();
	return Plugin_Continue;
}

void EventHost_CheckAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_iEventHosts > 0 || EventHost_Is(client))
		{
			EventHost_Check(client);
		}
	}
}

/** The running event `steamId` hosts on this server, into `eventId` ("" none). */
static void EventHost_Running(const char[] steamId, char[] eventId, int maxlen)
{
	eventId[0] = '\0';
	int now = GetTime();
	for (int i = 0; i < g_iEventHosts && steamId[0] != '\0'; i++)
	{
		if (StrEqual(g_sEventHostSteam[i], steamId) && g_iEventHostStart[i] <= now && now < g_iEventHostEnd[i])
		{
			strcopy(eventId, maxlen, g_sEventHostEvent[i]);
			return;
		}
	}
}

/** Why `steamId` is no longer host of `eventId`, for the log line. */
static void EventHost_Reason(const char[] steamId, const char[] eventId, char[] reason, int maxlen)
{
	strcopy(reason, maxlen, "the event was cancelled or moved off this server");
	for (int i = 0; i < g_iEventHosts; i++)
	{
		if (StrEqual(g_sEventHostEvent[i], eventId))
		{
			if (!StrEqual(g_sEventHostSteam[i], steamId))
			{
				strcopy(reason, maxlen, "the event has a new host");
			}
			else if (GetTime() >= g_iEventHostEnd[i])
			{
				strcopy(reason, maxlen, "the event ended");
			}
			else
			{
				strcopy(reason, maxlen, "the event has not started");
			}
			return;
		}
	}
}

/** Put the role on or take it off `client` to match the list, with a log line. */
void EventHost_Check(int client)
{
	char steamId[24], eventId[32];
	steamId[0] = '\0';
	if (Hud_IsHuman(client) && !GetClientAuthId(client, AuthId_SteamID64, steamId, sizeof(steamId)))
	{
		steamId[0] = '\0';
	}
	EventHost_Running(steamId, eventId, sizeof(eventId));
	if (StrEqual(eventId, g_sEventHostOf[client]))
	{
		return;
	}
	if (EventHost_Is(client))
	{
		char reason[64];
		EventHost_Reason(steamId, g_sEventHostOf[client], reason, sizeof(reason));
		LogMessage("Event host: role taken off %N (%s), event %s: %s", client, steamId, g_sEventHostOf[client], reason);
	}
	strcopy(g_sEventHostOf[client], sizeof(g_sEventHostOf[]), eventId);
	if (EventHost_Is(client))
	{
		LogMessage("Event host: role on %N (%s), host of event %s running on this server", client, steamId, eventId);
	}
	Overhead_Update(client);
}

/** Disconnect: the host left the server, so the role goes with them. */
void EventHost_OnDisconnect(int client)
{
	if (EventHost_Is(client))
	{
		char steamId[24];
		if (!GetClientAuthId(client, AuthId_SteamID64, steamId, sizeof(steamId), false))
		{
			steamId[0] = '\0';
		}
		LogMessage("Event host: role taken off %N (%s), event %s: they left the server", client, steamId, g_sEventHostOf[client]);
	}
	g_sEventHostOf[client][0] = '\0';
}

/** Connect: nobody inherits the slot's role. */
void EventHost_Reset(int client)
{
	g_sEventHostOf[client][0] = '\0';
}
