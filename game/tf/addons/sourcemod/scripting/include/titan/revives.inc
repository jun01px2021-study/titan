// titan-revives interface (titantf/titan#901, #1184): revive markers for
// players another plugin owns, such as the downed Medic of the "revive the
// Medic" side quest. Always optional: check
// GetFeatureStatus(FeatureType_Native, "TitanRevives_AddMarker") first.
#if defined _titan_revives_included
 #endinput
#endif
#define _titan_revives_included

/**
 * A revive marker for the dead `client` at `origin`, healed like any other
 * (any class of the client's team standing on it, TF2's revive when it fills).
 * Reuses the marker the client already has (TF2's own MvM marker too). A
 * marker made here never expires; it goes when the client respawns or leaves.
 *
 * @param client     A dead player on RED or BLU; fake clients are allowed.
 * @param origin     Where the marker stands (a new marker only).
 * @param maxHealth  Marker health to fill, 0 for half the client's max health.
 * @return           The marker entity, or -1 (revives off here, client alive, no edicts).
 */
native int TitanRevives_AddMarker(int client, const float origin[3], int maxHealth = 0);

/** Do revive markers run on this map now (titan_revive_enabled, the mode, the map)? */
native bool TitanRevives_IsActive();

/**
 * Does this dead player's respawn wait for a revive now (#1680)? A plugin that
 * respawns the downed as a group leaves such a player out for a moment: the
 * revive brings them back, or titan-revives lets the normal respawn go on. False
 * for any other number.
 */
native bool TitanRevives_IsHeld(int client);

public SharedPlugin __pl_titan_revives = { name = "titan-revives", file = "titan-revives.smx", required = 0, };

public void __pl_titan_revives_SetNTVOptional()
{
	MarkNativeAsOptional("TitanRevives_AddMarker");
	MarkNativeAsOptional("TitanRevives_IsActive");
	MarkNativeAsOptional("TitanRevives_IsHeld");
}
