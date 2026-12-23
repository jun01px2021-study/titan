// titan-hop: when an AFK player is offered another server, as pure rules (#181).
// Used by afk_offer.sp, tested by tests/test-titan-hop.sp.

/** An offered server has at least this many players... */
#define HOP_AFK_MIN_PLAYERS 4
/** ...and at least this many more than play here. */
#define HOP_AFK_MORE_PLAYERS 3

/**
 * Is this server quiet enough for an offer?
 *
 * @param active   Players here who are not AFK.
 * @param limit    `titan_hop_afk_players`: the most active players of a quiet server, -1 = never offer.
 */
bool AfkOffer_IsQuiet(int active, int limit)
{
	return limit >= 0 && active <= limit;
}

/** Is a server with `players` players worth leaving one with `active` active players for? */
bool AfkOffer_IsBusier(int players, int active)
{
	return players >= HOP_AFK_MIN_PLAYERS && players >= active + HOP_AFK_MORE_PLAYERS;
}
