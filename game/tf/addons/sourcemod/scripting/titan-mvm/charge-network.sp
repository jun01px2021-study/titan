// titan-mvm: the network's Overcharge Storms (#1973). Every server asks `GET /storms` each minute and
// at map start for the Storm that runs and those of the next 24 hours, so all of them start and end one
// at the same moment. While one is on:
//   mvm      Storm_Active is true (charge-storm.sp): 3x the charged robots, 1.5x their XP
//   normal   special robots come one after another the whole time (charge-guest.sp), for 1.5x XP
// Machine Attacks, Chaos mode, and maps and modes without special robots take no part and say nothing.
//
// Times are unix seconds on the API's clock (`now` of the answer), so a map change changes nothing.
// While the API is away the last plan stays, and a Storm still ends on time. A Storm that is gone from
// the plan was cancelled: it ends here too. titan_mvm_storm 0 takes this server out.
//
// Chat 10 min and 1 min before, at the start and at the end; from 10 min before, titan-hud's right
// panel counts down to the start and then to the end (timer.sp calls NetStorm_Panel).
//
// Log lines (grep "Overcharge Storm start\|new map\|end\|cancelled"), to compare a Storm with the time before it:
//   Overcharge Storm <start|new map|end|cancelled>: event <id>, unix <start> to <end>, <mvm|normal|none>,
//   special robots <n> so far, <n> in the <s> s before
// "new map": the map changed and the Storm goes on. "none": no special robots here at that moment. A
// cancelled one has its real end. The seconds before are 900, or fewer when the plugin loaded later.
// Robots of staff on MvM maps do not count.
//
// charge.sp calls NetStorm_OnMapStart, NetStorm_Tick and NetStorm_CountRobot.

#define NETSTORM_MAX 16              // STORMS_MAX of the API
#define NETSTORM_ID 32
#define NETSTORM_POLL 60.0
#define NETSTORM_BEFORE 900          // seconds before a Storm whose robots the log has
#define NETSTORM_SECONDS 1800        // seconds of robots kept
#define NETSTORM_OWNER "storm"
#define NETSTORM_ORDER 8             // above the run timer (10) and the tracked contracts (20 to 29)

#define NETSTORM_NONE 0
#define NETSTORM_MVM 1
#define NETSTORM_NORMAL 2

static char s_sNetPlaces[][] = { "none", "mvm", "normal" };

// The plan: the last good answer.
static char s_sNetId[NETSTORM_MAX][NETSTORM_ID];
static int s_iNetStart[NETSTORM_MAX];
static int s_iNetEnd[NETSTORM_MAX];
static int s_iNetCount;
static int s_iNetOffset;                         // the API's clock minus this server's
static float s_fNetNextPoll;                     // engine time
static bool s_bNetAway;                          // the last answer was not good (one log line per outage)

// The Storm that is on.
static bool s_bNetOn;
static bool s_bNetTold;                          // chat said that it is on
static bool s_bNetNewMap;                        // the map changed since: one log line
static char s_sNetOn[NETSTORM_ID];
static int s_iNetOnStart;
static int s_iNetOnEnd;
static int s_iNetRobots;                         // special robots since its start
static int s_iNetBefore;                         // and before it

static int s_iNetPlace;                          // NETSTORM_*, kept while a Storm is on or near
static int s_iNetSoon;                           // start of the Storm chat has announced, 0 none
static char s_sNetNoticed[NETSTORM_ID];
static int s_iNetNotice;                         // NetStorm_Notice told for it

// Special robots in each of the last seconds, on this server's clock.
static int s_iNetStamps[NETSTORM_SECONDS];
static int s_iNetCounts[NETSTORM_SECONDS];
static int s_iNetLoadedAt;

void NetStorm_OnMapStart()
{
	if (s_iNetLoadedAt == 0)
	{
		s_iNetLoadedAt = GetTime();
	}
	s_fNetNextPoll = 0.0; // the next tick asks
	s_iNetPlace = NETSTORM_NONE;
	s_bNetNewMap = s_bNetOn;
}

/** The API's clock now. */
static int NetStorm_Now()
{
	return GetTime() + s_iNetOffset;
}

/** A Storm of the network is on. */
bool NetStorm_Active()
{
	return s_bNetOn && g_cvStorm.BoolValue && NetStorm_Now() < s_iNetOnEnd;
}

/** From Charge_Apply: a robot became special. */
void NetStorm_CountRobot(int client)
{
	if (Special_IsForced(client))
	{
		return;
	}
	NetStorm_CountAdd(s_iNetStamps, s_iNetCounts, NETSTORM_SECONDS, GetTime());
	if (s_bNetOn)
	{
		s_iNetRobots++;
	}
}

/** What a Storm does on this map now. */
static int NetStorm_Place()
{
	if (Charge_Active())
	{
		return NETSTORM_MVM;
	}
	if (!g_cvCharge.BoolValue || Mvm_Playing() || !Visitor_MapMayHave()
		|| GetFeatureStatus(FeatureType_Native, "TitanLegends_AddGuest") != FeatureStatus_Available
		|| GetFeatureStatus(FeatureType_Native, "TitanLegends_NormalModeHere") != FeatureStatus_Available)
	{
		return NETSTORM_NONE;
	}
	int type = GameRules_GetProp("m_nGameType"); // CTF, CP and KOTH, payload: as titan-legends' neutral.sp
	return type >= 1 && type <= 3 && TitanLegends_NormalModeHere() ? NETSTORM_NORMAL : NETSTORM_NONE;
}

// ---- the plan ----

static void NetStorm_Poll()
{
	float now = GetEngineTime();
	if (!g_bApi || now < s_fNetNextPoll)
	{
		return;
	}
	s_fNetNextPoll = now + NETSTORM_POLL;
	TitanAPI_Get("/storms", null, NetStorm_OnPlan);
}

public void NetStorm_OnPlan(int httpStatus, JSON body, const char[] error, any data)
{
	if (httpStatus == 404)
	{
		s_iNetCount = 0; // an API without Storms
		return;
	}
	if (httpStatus != 200 || body == null || !NetStorm_Read(view_as<JSONObject>(body)))
	{
		if (!s_bNetAway)
		{
			s_bNetAway = true;
			LogMessage("Overcharge Storm plan: no answer (HTTP %d %s), the last plan of %d Storms stays", httpStatus, error, s_iNetCount);
		}
		return;
	}
	s_bNetAway = false;
}

/** False when the answer has no clock or no list: the last plan stays. */
static bool NetStorm_Read(JSONObject root)
{
	int now = NetStorm_Int(root, "now");
	if (now <= 0 || !root.HasKey("storms") || root.IsNull("storms"))
	{
		return false;
	}
	JSONArray list = view_as<JSONArray>(root.Get("storms"));
	if (list == null)
	{
		return false;
	}
	s_iNetOffset = now - GetTime();
	int count = 0;
	char kind[16];
	for (int i = 0; i < list.Length && count < NETSTORM_MAX; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		NetStorm_String(row, "kind", kind, sizeof(kind));
		NetStorm_String(row, "id", s_sNetId[count], sizeof(s_sNetId[]));
		s_iNetStart[count] = NetStorm_Int(row, "startsAt");
		s_iNetEnd[count] = NetStorm_Int(row, "endsAt");
		delete row;
		if (StrEqual(kind, "overcharge") && s_sNetId[count][0] != '\0' && s_iNetEnd[count] > s_iNetStart[count])
		{
			count++;
		}
	}
	delete list;
	s_iNetCount = count;
	return true;
}

static int NetStorm_Int(JSONObject row, const char[] key)
{
	return row.HasKey(key) && !row.IsNull(key) ? row.GetInt(key) : 0;
}

static void NetStorm_String(JSONObject row, const char[] key, char[] out, int maxlen)
{
	out[0] = '\0';
	if (row.HasKey(key) && !row.IsNull(key))
	{
		row.GetString(key, out, maxlen);
	}
}

// ---- start, end and what players see ----

/** Every second from charge.sp, before the robots of this second. */
void NetStorm_Tick()
{
	NetStorm_Poll();
	int now = NetStorm_Now();
	int index = g_cvStorm.BoolValue ? NetStorm_Running(s_iNetStart, s_iNetEnd, s_iNetCount, now) : -1;
	if (s_bNetOn && (index == -1 || !StrEqual(s_sNetId[index], s_sNetOn)))
	{
		NetStorm_End(now);
	}
	if (index == -1)
	{
		NetStorm_Soon(now);
		return;
	}
	s_iNetSoon = 0;
	s_iNetPlace = NetStorm_Place();
	s_iNetOnStart = s_iNetStart[index];
	s_iNetOnEnd = s_iNetEnd[index]; // staff may have moved it
	if (!s_bNetOn)
	{
		strcopy(s_sNetOn, sizeof(s_sNetOn), s_sNetId[index]);
		NetStorm_Start();
	}
	if (s_bNetNewMap && s_iNetPlace != NETSTORM_NONE)
	{
		s_bNetNewMap = false;
		NetStorm_Log("new map");
	}
	if (!s_bNetTold && s_iNetPlace != NETSTORM_NONE)
	{
		s_bNetTold = true;
		EmitSoundToAll(STORM_SOUND);
		PrintCenterTextAll("Overcharge Storm");
		NetStorm_Say("for", s_iNetOnEnd - now);
	}
}

static void NetStorm_Start()
{
	s_bNetOn = true;
	s_bNetTold = false;
	s_bNetNewMap = false;
	int start = s_iNetOnStart - s_iNetOffset; // on this server's clock, like the counts
	s_iNetRobots = NetStorm_CountSum(s_iNetStamps, s_iNetCounts, NETSTORM_SECONDS, start, GetTime() + 1);
	s_iNetBefore = NetStorm_CountSum(s_iNetStamps, s_iNetCounts, NETSTORM_SECONDS, start - NETSTORM_BEFORE, start);
	NetStorm_Log("start");
}

static void NetStorm_End(int now)
{
	bool cancelled = NetStorm_IsCancelled(s_iNetOnEnd, now);
	if (cancelled)
	{
		s_iNetOnEnd = now;
	}
	s_iNetPlace = NetStorm_Place();
	NetStorm_Log(cancelled ? "cancelled" : "end");
	s_bNetOn = false;
	if (s_bNetTold && s_iNetPlace != NETSTORM_NONE && !Storm_Active())
	{
		Titan_PrintPlainAll("The %sOvercharge Storm%s is over.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
	}
}

static void NetStorm_Log(const char[] what)
{
	LogMessage("Overcharge Storm %s: event %s, unix %d to %d, %s, special robots %d so far, %d in the %d s before",
		what, s_sNetOn, s_iNetOnStart, s_iNetOnEnd, s_sNetPlaces[s_iNetPlace], s_iNetRobots, s_iNetBefore,
		NetStorm_Counted(s_iNetOnStart - s_iNetOffset, s_iNetLoadedAt, NETSTORM_BEFORE));
}

/** No Storm is on: says when the next one is 10 min and 1 min away. */
static void NetStorm_Soon(int now)
{
	s_iNetSoon = 0;
	int next = g_cvStorm.BoolValue ? NetStorm_Next(s_iNetStart, s_iNetCount, now) : -1;
	int notice = next == -1 ? 0 : NetStorm_Notice(s_iNetStart[next] - now);
	if (notice == 0)
	{
		s_iNetPlace = NETSTORM_NONE;
		return;
	}
	s_iNetPlace = NetStorm_Place();
	if (s_iNetPlace == NETSTORM_NONE)
	{
		return;
	}
	s_iNetSoon = s_iNetStart[next];
	if (!StrEqual(s_sNetId[next], s_sNetNoticed))
	{
		strcopy(s_sNetNoticed, sizeof(s_sNetNoticed), s_sNetId[next]);
		s_iNetNotice = 0;
	}
	if (notice > s_iNetNotice)
	{
		s_iNetNotice = notice;
		NetStorm_Say("in", s_iNetSoon - now);
	}
}

/** "Overcharge Storm in 10 min", "Overcharge Storm for 15 min", and what it does here. */
static void NetStorm_Say(const char[] when, int seconds)
{
	Titan_PrintPlainAll("%sOvercharge Storm%s %s %d min across Titan: %s.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT, when, NetStorm_Minutes(seconds),
		s_iNetPlace == NETSTORM_MVM ? "3x charged robots, 1.5x their XP" : "special robots keep coming, 1.5x their XP");
}

/** From TitanHud_OnPanelRefresh (timer.sp): one line that counts down, so a late joiner sees it too. */
void NetStorm_Panel(int client)
{
	int now = NetStorm_Now();
	bool active = NetStorm_Active();
	if (s_iNetPlace == NETSTORM_NONE || (!active && s_iNetSoon <= now))
	{
		TitanHud_ClearPanel(client, NETSTORM_OWNER);
		return;
	}
	char left[16], text[64];
	NetStorm_Clock((active ? s_iNetOnEnd : s_iNetSoon) - now, left, sizeof(left));
	FormatEx(text, sizeof(text), active ? "Overcharge Storm: %s\n \n" : "Overcharge Storm in %s\n \n", left);
	TitanHud_SetPanelLine(client, NETSTORM_OWNER, NETSTORM_ORDER, text);
}
