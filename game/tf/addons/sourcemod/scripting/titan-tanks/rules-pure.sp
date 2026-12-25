// titan-tanks: the rules, without the game (tests/test-titan-tanks.sp).

#define RULES_BODY_MIDDLE 41.0   // half of the standing hull: from the feet up to the anchor of the tank
#define RULES_TRACK_SPEED 80.0   // units a second at which TF2 plays the tracks of a full-size Tank at rate 1
#define RULES_TRACK_RATE_MAX 6.0
#define RULES_OWN_DAMAGE 0.5     // what a tank takes from its own shell

enum TanksWord
{
	TanksWord_Status = 0,
	TanksWord_Start,
	TanksWord_Stop,
}

/** The word after `sm_tanks`; anything unknown shows the status. */
stock TanksWord Rules_ParseWord(const char[] word)
{
	if (StrEqual(word, "start", false))
	{
		return TanksWord_Start;
	}
	return StrEqual(word, "stop", false) ? TanksWord_Stop : TanksWord_Status;
}

/** Maps with a goal and two sides that both can drive on. */
stock bool Rules_MapOk(const char[] map)
{
	static const char prefixes[][] = { "koth_", "cp_", "pl_", "plr_", "ctf_", "sd_" };
	for (int i = 0; i < sizeof(prefixes); i++)
	{
		if (strncmp(map, prefixes[i], strlen(prefixes[i]), false) == 0)
		{
			return true;
		}
	}
	return false;
}

/** Modes of titan-modes that are plain TF2 underneath; "" is a map without a mode of its own. */
stock bool Rules_ModeOk(const char[] id)
{
	return id[0] == '\0' || StrEqual(id, "halloween") || StrEqual(id, "winter");
}

/**
 * The team that gets the wreck, 0 for none. Only a kill by an enemy counts, so nobody can throw the round away with
 * `kill`: TF2 itself gives a suicide or a fall soon after a hit to the player who hit last.
 */
stock int Rules_WreckTeam(int victimTeam, int attackerTeam)
{
	bool fair = (victimTeam == 2 || victimTeam == 3) && (attackerTeam == 2 || attackerTeam == 3);
	return fair && victimTeam != attackerTeam ? attackerTeam : 0;
}

/** The team (2 RED, 3 BLU) that has `limit` wrecks, 0 for none yet; no limit is 0. The higher count wins, RED on a tie. */
stock int Rules_Winner(int red, int blu, int limit)
{
	if (limit <= 0 || (red < limit && blu < limit))
	{
		return 0;
	}
	return blu > red ? 3 : 2;
}

/** Full seconds until the cannon is ready, rounded up; 0 is ready. */
stock int Rules_SecondsLeft(float now, float readyAt)
{
	return readyAt <= now ? 0 : RoundToCeil(readyAt - now);
}

/** The playback rate of the tracks for `speed` units a second forward (below 0: backward) at `scale`. */
stock float Rules_TrackRate(float speed, float scale)
{
	if (scale <= 0.0)
	{
		return 0.0;
	}
	float rate = FloatAbs(speed) / (RULES_TRACK_SPEED * scale);
	return rate > RULES_TRACK_RATE_MAX ? RULES_TRACK_RATE_MAX : rate;
}

/**
 * Where the body stands on its anchor in the middle of the player: centred, its lowest point at the feet. `mins` and
 * `maxs` are the model's bounds at full size. False for a model without a size.
 */
stock bool Rules_PlaceBody(const float mins[3], const float maxs[3], float scale, float at[3])
{
	if (maxs[0] - mins[0] < 1.0 || maxs[1] - mins[1] < 1.0 || maxs[2] - mins[2] < 1.0)
	{
		return false;
	}
	at[0] = -0.5 * (mins[0] + maxs[0]) * scale;
	at[1] = -0.5 * (mins[1] + maxs[1]) * scale;
	at[2] = -RULES_BODY_MIDDLE - mins[2] * scale;
	return true;
}

/** Stock health of a class by TFClassType, for a player who gets out of his tank. */
stock int Rules_ClassHealth(int class)
{
	static const int health[] = { 125, 125, 125, 200, 175, 150, 300, 175, 125, 125 };
	return class >= 0 && class < sizeof(health) ? health[class] : 125;
}

/** The part of the tank's health he had, of his class's health, and never less than 1: getting out does not heal. */
stock int Rules_HealthAfter(int health, int most, int classHealth)
{
	if (most <= 0 || health >= most)
	{
		return classHealth;
	}
	int left = RoundToFloor(float(classHealth) * float(health) / float(most));
	return left < 1 ? 1 : left;
}
