// The target spot of the Idle server (titantf/titan#1754): where AFK players stand so others can level strange
// weapons on them. Implemented by game/server/plugins/achievement_strange. Always optional: include it with
// REQUIRE_PLUGIN undefined and check GetFeatureStatus before a call.
#if defined _titan_idle_farm_included
 #endinput
#endif
#define _titan_idle_farm_included

/** Is this player alive, on RED or BLU, and on the target spot of their team? False off the Idle server. */
native bool TitanIdleFarm_OnSpot(int client);

/**
 * Puts a living player on the target spot of their team. They keep their health and can walk away.
 * False when nobody has spawned on the other team yet, or off the Idle server.
 */
native bool TitanIdleFarm_GoToSpot(int client);

public SharedPlugin __pl_titan_idle_farm = { name = "titan-idle-farm", file = "achievement_strange.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_idle_farm_SetNTVOptional()
{
	MarkNativeAsOptional("TitanIdleFarm_OnSpot");
	MarkNativeAsOptional("TitanIdleFarm_GoToSpot");
}
#endif
