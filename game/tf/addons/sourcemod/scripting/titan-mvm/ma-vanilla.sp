// titan-mvm: Machine Attacks features on the other MvM maps (#307).
//
// Machine Attacks (mvm_ma_ maps) has features that need nothing of its maps, and features that
// are the maps' own entities. titan_mvm_ma_vanilla (1) turns the first kind on for every mvm_ map:
//   - Chaos mode (chaos.sp): the !chaos vote runs on every mission, not only on Machine Attacks
//     maps and Nightmare missions.
// Already map-independent, with their own settings:
//   - progress scaling (scale.sp, #139): titan_mvm_scale_progress 2 runs it on every mvm_ map;
//   - the !upgrades menu (upgrade-menu.sp): any map that switches to a custom upgrade list;
//   - mission challenges (titan-mvm-challenges): a configs/mvm-challenges/<map>.cfg per map.
// Machine Attacks maps only, as they are the maps' entities or story: the buff intel (ma-intel.sp,
// the maps' RED item_teamflags), the episode 7 and 8 upgrade lists (the maps' logic switches the
// station to scripts/ma_pu), the story boss (titan-legends), the episode XP (titan-economy) and
// the Machine Attacks challenge checklists (the maps' outputs).
//
// Each map start logs which of them run on the map.

static ConVar g_cvMaVanilla;

void MaVanilla_Init()
{
	g_cvMaVanilla = CreateConVar("titan_mvm_ma_vanilla", "1", "Machine Attacks features that need no Machine Attacks map also run on the other mvm_ maps: the Chaos mode vote on every mission (0 off: Machine Attacks maps and Nightmare missions only)", _, true, 0.0, true, 1.0);
}

/** The Machine Attacks features that need no Machine Attacks map run on this mvm_ map. */
bool MaVanilla_On()
{
	return g_cvMaVanilla.BoolValue && Mvm_MapContains("mvm_");
}

void MaVanilla_OnConfigsExecuted()
{
	// The map's own configs may still be on their way: log once they ran.
	CreateTimer(2.0, Timer_MaVanillaLog, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_MaVanillaLog(Handle timer)
{
	if (!Mvm_MapContains("mvm_"))
	{
		return Plugin_Stop;
	}
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	bool ma = Mvm_MapContains("mvm_ma_");
	ConVar chaos = FindConVar("titan_mvm_chaos");
	ConVar progress = FindConVar("titan_mvm_scale_progress");
	char label[64], why[64];
	bool chaosOn = chaos != null && chaos.BoolValue && Chaos_MissionAllowed(label, sizeof(label), why, sizeof(why));
	int mode = progress == null ? 0 : progress.IntValue;
	bool progressOn = mode == 2 || (mode == 1 && ma);
	LogMessage("Machine Attacks features (#307) on %s (%s, titan_mvm_ma_vanilla %d): Chaos vote %s, progress scaling %s, !upgrades menu on, buff intel %s",
		map, ma ? "Machine Attacks map" : "vanilla map", g_cvMaVanilla.IntValue,
		chaosOn ? "on" : "off", progressOn ? "on" : "off", ma ? "on" : "off (needs the map's flags)");
	return Plugin_Stop;
}
