// titan-seasonal: word of the next New Year show some minutes ahead (#1684), so
// players can stay for it, and the native that tells titan-law when a midnight
// has just passed (its `newyear_show` counts for everyone who was here). Only
// the 27 real midnights count (newyear_pure.sp): no test, no preview, and none
// while `titan_newyear` is 0.

static int s_iNoticeAt; // the midnight the notice went out for

void NYNotice_Init()
{
	CreateTimer(5.0, Timer_NYNotice, _, TIMER_REPEAT);
}

static bool NYNotice_On()
{
	ConVar cv = FindConVar("titan_newyear");
	return cv != null && cv.BoolValue;
}

/** A midnight's countdown begins before an item's show started now would be over (#1979). */
bool NYNotice_Near()
{
	int at, hours, year;
	int now = GetTime();
	return NYNotice_On() && NY_NextMidnight(now, at, hours, year, 0) && Fw_MeetsNewYear(now, at);
}

public Action Timer_NYNotice(Handle timer)
{
	int at, hours, year;
	int now = GetTime();
	if (!NYNotice_On() || !NY_NextMidnight(now, at, hours, year, 0) || !NY_NoticeDue(now, at, s_iNoticeAt))
	{
		return Plugin_Continue;
	}
	s_iNoticeAt = at;
	char first[40], zone[16];
	NY_FirstPlace(hours, first, sizeof(first));
	NY_ZoneLabel(hours, zone, sizeof(zone));
	int minutes = NY_NoticeMinutes(now, at);
	int told, contracts;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Seasonal_IsHuman(client))
		{
			continue;
		}
		told++;
		bool contract = g_bApi && Titan_HasCampaignModule(client, LAW_NEWYEAR_SHOW);
		contracts += contract ? 1 : 0;
		Titan_PrintPlain(client, "%sNew Year fireworks in %d minutes\x01: it will be %d in %s (%s).%s", NY_COLOR, minutes, year, first, zone,
			contract ? " Be on a server then and your New Year contract counts, AFK too." : "");
	}
	LogMessage("New Year: notice %s, %d min ahead, told %d players, %d with the contract", zone, minutes, told, contracts);
	return Plugin_Continue;
}

/** TitanSeasonal_NewYearPassed (include/titan/seasonal.inc). */
public any Native_NewYearPassed(Handle plugin, int numParams)
{
	return NYNotice_On() ? NY_Passed(GetTime(), GetNativeCell(1)) : 0;
}
