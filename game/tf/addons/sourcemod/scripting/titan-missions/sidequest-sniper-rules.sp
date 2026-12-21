// titan-missions: the sniper nest side quest's rules (#1183), with no game
// state. Tested alone by tests/test-titan-missions-sq-sniper.sp. Everything
// here is `stock`: the plugin and the test each use their own part.

#define SQ_SNIPER_HEALTH_BASE 1200   // the elite Sniper's health with no defenders
#define SQ_SNIPER_HEALTH_EACH 150    // and this much more for each defender
#define SQ_SNIPER_HEALTH_MOST 3000   // never more than this
#define SQ_SNIPER_NEAR 500.0         // a nest closer to the hatch than this is no nest
#define SQ_SNIPER_FAR 3000.0         // nor one farther than this
#define SQ_SNIPER_BEST 1400.0        // the distance a nest is best at
#define SQ_SNIPER_HIGH_MOST 768.0    // height above the hatch counted at most
#define SQ_SNIPER_LOW_MOST -256.0    // height below the hatch counted at most
#define SQ_SNIPER_SEES 600.0         // score for a clear view of the hatch

/** The elite Sniper's health for `defenders` humans on the quest team, capped. */
stock int SideQuest_SniperHealth(int defenders)
{
	int health = SQ_SNIPER_HEALTH_BASE + SQ_SNIPER_HEALTH_EACH * (defenders > 0 ? defenders : 0);
	return health > SQ_SNIPER_HEALTH_MOST ? SQ_SNIPER_HEALTH_MOST : health;
}

/** The max health bonus that lifts a robot of `most` max health to `target` (never below 0). */
stock int SideQuest_SniperBonus(int target, int most)
{
	return target > most ? target - most : 0;
}

/** May this robot be the elite Sniper? A living Sniper on the robot team, not a giant, not the bomb carrier. */
stock bool SideQuest_SniperPickable(bool sniper, bool alive, bool robot, bool giant, bool carrier)
{
	return sniper && alive && robot && !giant && !carrier;
}

/**
 * A nest candidate's score: `height` above the hatch (or what it overlooks),
 * `distance` from it, `sees` a clear line to it. Higher is better; -1 when
 * it is too near or too far to be a nest.
 */
stock float SideQuest_SniperSpotScore(float height, float distance, bool sees)
{
	if (distance < SQ_SNIPER_NEAR || distance > SQ_SNIPER_FAR)
	{
		return -1.0;
	}
	float counted = height > SQ_SNIPER_HIGH_MOST ? SQ_SNIPER_HIGH_MOST : (height < SQ_SNIPER_LOW_MOST ? SQ_SNIPER_LOW_MOST : height);
	float score = 1000.0 + counted * 2.0 - FloatAbs(distance - SQ_SNIPER_BEST) * 0.25 + (sees ? SQ_SNIPER_SEES : 0.0);
	return score > 0.0 ? score : 0.0;
}

/** The index of the best score that is not negative, -1 when there is none. */
stock int SideQuest_SniperBestSpot(const float[] scores, int count)
{
	int best = -1;
	for (int i = 0; i < count; i++)
	{
		if (scores[i] >= 0.0 && (best == -1 || scores[i] > scores[best]))
		{
			best = i;
		}
	}
	return best;
}

/**
 * 1 when a defender killed it, -1 when it left the game, died another way or
 * the clock ran out with it alive, else 0.
 */
stock int SideQuest_SniperResult(bool present, bool alive, bool killed, bool timeUp)
{
	if (killed)
	{
		return 1;
	}
	if (!present || !alive || timeUp)
	{
		return -1;
	}
	return 0;
}
