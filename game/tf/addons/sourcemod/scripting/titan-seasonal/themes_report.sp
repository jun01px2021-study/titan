// titan-seasonal: tells the admin panel which theme this map has and why
// (`POST /themes/report`, titantf/titan#330). Sent a second after a change, so
// several changes are one report, and at every map start. A report that does not
// arrive is tried again, each time a bit later, until it does; what is sent is
// always how things are at that moment.

#define THEME_REPORT_LOST  60.0  // no answer after this long: it is not coming
#define THEME_REPORT_MAX   300.0 // the longest wait between two tries

static Handle s_hReportSoon;
static bool s_bReportDue;
static bool s_bReportBusy;
static int s_iReport;             // the number of the last one sent
static int s_iReportFails;
static float s_flReportSent;
static float s_flReportNext;      // not before

/** The theme, or a choice about it, changed. */
void ThemeReport_Changed()
{
	s_bReportDue = true;
	s_iReportFails = 0;
	s_flReportNext = 0.0;
	if (s_hReportSoon == null)
	{
		s_hReportSoon = CreateTimer(1.0, Timer_ThemeReport);
	}
}

public Action Timer_ThemeReport(Handle timer)
{
	s_hReportSoon = null;
	ThemeReport_Send();
	return Plugin_Stop;
}

/** Sends a report that is due, if it may go now; the clock of themes_choose.sp calls it too. */
void ThemeReport_Send()
{
	float now = GetEngineTime();
	if (s_bReportBusy && now - s_flReportSent > THEME_REPORT_LOST)
	{
		s_bReportBusy = false;
		s_bReportDue = true;
	}
	if (!s_bReportDue || s_bReportBusy || now < s_flReportNext || !g_bApi
		|| GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available)
	{
		return;
	}
	JSONObject body = new JSONObject();
	if (ThemeChoose_Fill(body))
	{
		s_bReportDue = false;
		s_bReportBusy = true;
		s_flReportSent = now;
		TitanAPI_Post("/themes/report", body, ThemeReport_OnAnswer, ++s_iReport);
	}
	delete body;
}

public void ThemeReport_OnAnswer(int httpStatus, JSON body, const char[] error, any data)
{
	if (data != s_iReport || !s_bReportBusy)
	{
		return; // a late answer to one that was given up
	}
	s_bReportBusy = false;
	if (httpStatus >= 200 && httpStatus < 300)
	{
		s_iReportFails = 0;
		return;
	}
	// 404: the website does not know the reports yet.
	if (httpStatus != 0 && httpStatus != 404 && httpStatus != 429 && httpStatus < 500)
	{
		LogError("Theme: the website refused the report (HTTP %d): %s", httpStatus, error);
		return;
	}
	s_iReportFails++;
	float wait = 10.0 * float(1 << (s_iReportFails < 6 ? s_iReportFails - 1 : 5));
	s_flReportNext = GetEngineTime() + (wait < THEME_REPORT_MAX ? wait : THEME_REPORT_MAX);
	s_bReportDue = true;
}
