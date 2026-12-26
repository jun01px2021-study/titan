// titan-server: TF2's bots and CBaseNPC number their route searches apart (titantf/titan#2465).
//
// A route search over the nav mesh writes its number on every area it visits, so "my number is on it" means "already
// seen". TF2's own bots and the CBaseNPC extension (pets, Slender Fortress) write on the same areas, but each counts its
// own searches from 1. When one reaches a number that the other left on an area, it follows the other search's old links,
// its list can become a ring, the search never ends and the watchdog stops the server in the middle of a match.
//
// So TF2's counter moves to the upper half of its 32 bits and CBaseNPC keeps the lower half. They can only meet again
// after two billion searches, and every map start checks. The game only compares the number, it has no other meaning.
// The same fix as Renown's nav_marker.inc.

#define NAVMARKER_GAMEDATA "titan.navmarker"
#define NAVMARKER_UPPER_HALF 0x80000000

Address g_pNavMarker = Address_Null;
bool g_bNavMarkerLogged;

/** On plugin start and on every map start: no search runs then. */
void NavMarker_Separate()
{
	if (g_pNavMarker == Address_Null && !NavMarker_Find())
	{
		if (!g_bNavMarkerLogged)
		{
			g_bNavMarkerLogged = true;
			LogMessage("Route searches: TF2's counter was not found (gamedata/%s.txt), TF2's bots and CBaseNPC still share numbers (#2465)", NAVMARKER_GAMEDATA);
		}
		return;
	}
	int before = LoadFromAddress(g_pNavMarker, NumberType_Int32);
	bool moved = NavMarker_Raise();
	if (moved || !g_bNavMarkerLogged)
	{
		g_bNavMarkerLogged = true;
		LogMessage("Route searches: TF2's bots and CBaseNPC count apart (TF2's counter was 0x%08X, now 0x%08X) (#2465)",
			before, LoadFromAddress(g_pNavMarker, NumberType_Int32));
	}
}

static bool NavMarker_Find()
{
	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), "gamedata/%s.txt", NAVMARKER_GAMEDATA);
	if (!FileExists(path)) // else SourceMod logs an error of its own
	{
		return false;
	}
	GameData conf = new GameData(NAVMARKER_GAMEDATA);
	if (conf == null)
	{
		return false;
	}
	g_pNavMarker = conf.GetMemSig("CNavArea::m_masterMarker");
	delete conf;
	return g_pNavMarker != Address_Null;
}

/** True when the counter was in the lower half and moved. The new number is on no area: nothing has counted that far. */
bool NavMarker_Raise()
{
	int marker = LoadFromAddress(g_pNavMarker, NumberType_Int32);
	if ((marker & NAVMARKER_UPPER_HALF) != 0)
	{
		return false;
	}
	StoreToAddress(g_pNavMarker, marker | NAVMARKER_UPPER_HALF, NumberType_Int32, false);
	return true;
}
