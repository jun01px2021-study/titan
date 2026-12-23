// titan-players: who the spawn room protects, as pure rules (#171). A player who
// has done nothing since the spawn, or is AFK, takes no damage in the spawn room;
// any key or a turn of the view ends it, so nobody fights while protected.
// Used by spawn_protect.sp, tested by tests/test-titan-players.sp.

/**
 * May this player be protected now?
 *
 * @param inRoom    Stands in a spawn room.
 * @param normal    Normal game mode, on a map with protection.
 * @param autoplay  The server plays for them (#1417), so they fight.
 * @param attack    An attack key is down.
 * @param away      Marked AFK.
 * @param input     Pressed a key or turned the view since the spawn.
 */
bool SpawnProtect_May(bool inRoom, bool normal, bool autoplay, bool attack, bool away, bool input)
{
	return inRoom && normal && !autoplay && !attack && (away || !input);
}

/**
 * Does this input end the protection? A player AFK by hand (`!afk`) may bump the
 * mouse or close a menu: only a move or a shot brings them back, and a shot ends it at once.
 */
bool SpawnProtect_Ends(bool anyInput, bool attack, bool manualAfk)
{
	return attack || (anyInput && !manualAfk);
}
