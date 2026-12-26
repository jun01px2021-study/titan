// titan-server: which gap between two frames is a freeze worth a log line. No game calls, so tests/ can run it.

/** Shorter gaps are a busy frame, not a freeze that players see. */
#define FREEZE_MS 100
/** The first seconds of a map are its loading, not play. */
#define FREEZE_MAP_SECONDS 10.0
/** Lines per map; the line at the end of the map counts them all. */
#define FREEZE_LINES 25
/** An event this many seconds ago is named as what came just before. */
#define FREEZE_EVENT_SECONDS 5.0

bool Freeze_Is(int ms, float mapSeconds, int humans)
{
	return ms >= FREEZE_MS && mapSeconds >= FREEZE_MAP_SECONDS && humans > 0;
}

/** What happened just before: "wave start 0.3 s before", or "nothing noted". `ago` is below 0 when nothing has happened yet. */
void Freeze_Before(const char[] event, float ago, char[] buffer, int maxlen)
{
	if (event[0] == '\0' || ago < 0.0 || ago > FREEZE_EVENT_SECONDS)
	{
		strcopy(buffer, maxlen, "nothing noted");
		return;
	}
	FormatEx(buffer, maxlen, "%s %.1f s before", event, ago + 0.05); // SourceMod cuts digits off, it does not round
}
