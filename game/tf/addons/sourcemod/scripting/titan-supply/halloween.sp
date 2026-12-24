// Halloween collectibles (#362): while Halloween is on, a stone gargoyle and a
// tombstone come up somewhere on the map every 8 to 12 minutes of play, for
// four minutes. Everyone can collect each of them once ([RELOAD], like any
// oddity): 25 base XP and the law codes collect_item and collect_gargoyle /
// collect_tombstone, which the Real Nightmare challenges count. Not on the
// servers where play pays nothing.

#define HALLOWEEN_FIRST 120.0  // seconds from the map start to the first pair
#define HALLOWEEN_EVERY_MIN 480.0
#define HALLOWEEN_EVERY_MAX 720.0
#define HALLOWEEN_RETRY 15.0   // nobody here, no round or no spot yet
#define HALLOWEEN_LIFETIME 240.0

#define MDL_GARGOYLE "models/props_manor/gargoyle_01.mdl"

static const char s_sTombstoneModels[][] =
{
	"models/props_halloween/tombstone_01.mdl",
	"models/props_halloween/tombstone_02.mdl"
};

void Halloween_Precache()
{
	PrecacheModel(MDL_GARGOYLE);
	for (int i = 0; i < sizeof(s_sTombstoneModels); i++)
	{
		PrecacheModel(s_sTombstoneModels[i]);
	}
}

void Halloween_Schedule(float seconds)
{
	CreateTimer(seconds, Timer_HalloweenItems, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_HalloweenItems(Handle timer)
{
	if (Util_IsFarmMode())
	{
		return Plugin_Stop;
	}
	if (Util_Holiday() != HOLIDAY_HALLOWEEN || Util_IsDodgeball())
	{
		Halloween_Schedule(HALLOWEEN_EVERY_MIN);
		return Plugin_Stop;
	}
	if (Titan_CountPlayers() < 1 || !Util_IsRoundActive() || !Util_IsSpot(g_flPosOddity[0]) || !Util_IsSpot(g_flPosOddity[1]))
	{
		Halloween_Schedule(HALLOWEEN_RETRY);
		return Plugin_Stop;
	}
	Oddity_Spawn(MDL_GARGOYLE, "", g_flPosOddity[0], 1.0, false, false, HALLOWEEN_LIFETIME);
	Oddity_Spawn(s_sTombstoneModels[GetRandomInt(0, sizeof(s_sTombstoneModels) - 1)], "", g_flPosOddity[1], 1.0, false, false, HALLOWEEN_LIFETIME);
	PrintToChatAll("\x07E0DA66A gargoyle and a tombstone have risen somewhere on the map. Find them before they sink back!");
	LogMessage("Halloween: a gargoyle at %.0f %.0f %.0f and a tombstone at %.0f %.0f %.0f",
		g_flPosOddity[0][0], g_flPosOddity[0][1], g_flPosOddity[0][2],
		g_flPosOddity[1][0], g_flPosOddity[1][1], g_flPosOddity[1][2]);
	Halloween_Schedule(GetRandomFloat(HALLOWEEN_EVERY_MIN, HALLOWEEN_EVERY_MAX));
	return Plugin_Stop;
}

/** Law progress of a collected gargoyle or tombstone; false for any other model. */
bool Halloween_Collected(int client, const char[] model)
{
	if (StrContains(model, "gargoyle") != -1)
	{
		Law_Progress(client, 0, LAW_COLLECT_GARGOYLE);
		return true;
	}
	if (StrContains(model, "tombstone") != -1)
	{
		Law_Progress(client, 0, LAW_COLLECT_TOMBSTONE);
		return true;
	}
	return false;
}
