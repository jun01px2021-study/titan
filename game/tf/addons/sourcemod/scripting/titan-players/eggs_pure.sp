// titan-players: who hears of a found pet egg (#2001). No game calls here, so
// tests/players-eggs.sp can include it.

/** The rarest eggs are told to everyone on the server, the others to the finder. */
stock bool Eggs_TellAll(const char[] quality)
{
	return StrEqual(quality, "Legendary") || StrEqual(quality, "Mythic");
}
