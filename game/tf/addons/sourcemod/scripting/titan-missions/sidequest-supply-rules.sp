// titan-missions: rules of the supply run (#1185, Renown's second batch,
// renowntf/renown#281 item 6) with no game state. Tested alone by
// tests/test-titan-missions-sq-supply.sp. Everything here is `stock`.

#define SQ_SUPPLY_REACH 64.0        // a teammate this close (flat) picks the briefcase up
#define SQ_SUPPLY_REACH_HEIGHT 72.0 // and at most this far above or below it
#define SQ_SUPPLY_GROUND 20.0       // seconds a dropped briefcase may lie before it returns (failed)
#define SQ_SUPPLY_APART 1200.0      // the drop zone is at least this far from the pickup

/**
 * Never on CTF maps: the map's name starts with ctf_, or it has TF2's intel
 * (item_teamflag, `hasFlag`). MvM's bomb is an item_teamflag too, so on MvM
 * (`mvm`) only the name counts.
 */
stock bool SideQuest_SupplyBlocked(const char[] map, bool hasFlag, bool mvm)
{
	return StrContains(map, "ctf_", false) == 0 || (hasFlag && !mvm);
}

/** `at` is within `radius` of `center` on the flat and within `height` above or below it. */
stock bool SideQuest_SupplyWithin(const float at[3], const float center[3], float radius, float height)
{
	float dz = at[2] - center[2];
	if (dz < -height || dz > height)
	{
		return false;
	}
	float dx = at[0] - center[0];
	float dy = at[1] - center[1];
	return dx * dx + dy * dy <= radius * radius;
}

/**
 * May a player standing at `at` take the briefcase lying at `spot`? Only a
 * living one of the quest team (`team` is theirs, `questTeam` the quest's),
 * within SQ_SUPPLY_REACH.
 */
stock bool SideQuest_SupplyCanPick(int team, int questTeam, bool alive, const float at[3], const float spot[3])
{
	return alive && team == questTeam && SideQuest_SupplyWithin(at, spot, SQ_SUPPLY_REACH, SQ_SUPPLY_REACH_HEIGHT);
}

/**
 * Seconds the dropped briefcase may still lie on the ground: dropped at
 * `droppedAt` (game time; 0 = not dropped, the whole SQ_SUPPLY_GROUND), never below 0.
 */
stock float SideQuest_SupplyGroundLeft(float droppedAt, float now)
{
	if (droppedAt <= 0.0)
	{
		return SQ_SUPPLY_GROUND;
	}
	float left = SQ_SUPPLY_GROUND - (now - droppedAt);
	return left < 0.0 ? 0.0 : left;
}

/**
 * 1 delivered (won; also on the last tick), -1 the briefcase lay on the
 * ground too long (`groundLeft` 0) or the clock ran out, else 0.
 */
stock int SideQuest_SupplyResult(bool delivered, float groundLeft, bool timeUp)
{
	if (delivered)
	{
		return 1;
	}
	return groundLeft <= 0.0 || timeUp ? -1 : 0;
}

/** How far the run got, 0 to `total` (pickup to drop zone): `total` less the distance `left`. */
stock float SideQuest_SupplyProgress(float total, float left)
{
	float done = total - left;
	if (done < 0.0)
	{
		return 0.0;
	}
	return done > total ? total : done;
}
