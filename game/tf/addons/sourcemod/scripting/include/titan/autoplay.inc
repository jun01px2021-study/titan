// AFK autoplay (titantf/titan#1417): a server-side bot plays for an AFK player
// until they are back. Implemented by titan-autoplay. Always optional: include
// it with REQUIRE_PLUGIN undefined and ask through TitanAutoplay_Is().
//
// While this is true for a player their keys come from the server, so nothing
// they do may earn XP, currency, drops, contract progress or stats.
#if defined _titan_autoplay_included
 #endinput
#endif
#define _titan_autoplay_included

/** Is the server playing for this player now? False for anyone not in game. */
native bool Titan_IsAutoplaying(int client);

/**
 * Would the server play for this player if they were AFK now? True when autoplay
 * is on, can play the running mode on this map and the player has not turned it
 * off. Says nothing about the player being AFK.
 */
native bool Titan_WillAutoplay(int client);

/** The server started playing for `client`. */
forward void Titan_OnAutoplayStart(int client);

/** `client` has control again (or the server stopped playing for them). */
forward void Titan_OnAutoplayStop(int client);

/** Titan_IsAutoplaying, false without titan-autoplay. */
stock bool TitanAutoplay_Is(int client)
{
	return GetFeatureStatus(FeatureType_Native, "Titan_IsAutoplaying") == FeatureStatus_Available
		&& Titan_IsAutoplaying(client);
}

/** Titan_WillAutoplay, false without titan-autoplay. */
stock bool TitanAutoplay_Will(int client)
{
	return GetFeatureStatus(FeatureType_Native, "Titan_WillAutoplay") == FeatureStatus_Available
		&& Titan_WillAutoplay(client);
}

public SharedPlugin __pl_titan_autoplay = { name = "titan-autoplay", file = "titan-autoplay.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_autoplay_SetNTVOptional()
{
	MarkNativeAsOptional("Titan_IsAutoplaying");
	MarkNativeAsOptional("Titan_WillAutoplay");
}
#endif
