// titan-spyops: the rules of the operation, without game state. Tested by tests/test-titan-spyops.sp, which includes
// titan-missions/sidequest-defuse-rules.sp first, as titan-spyops.sp does. Everything here is `stock`.

#define RULES_TALK_TICKS 4       // half seconds one line of a contact stays before the next
#define RULES_TALK_RADIUS 110.0  // this close to a contact is listening
#define RULES_BOMB_RADIUS 150.0
#define RULES_HEIGHT 100.0       // on the same floor
#define RULES_NO_WIRE 0.5        // speed of the defuse without the clockmaker's advice
#define RULES_HELP_TICKS 4       // half seconds of help that earn the reward

/** What a team has to do next. */
enum SpyStage
{
	SpyStage_Handler = 0, // hear the briefing
	SpyStage_Clerk,       // learn where the bomb is
	SpyStage_Bomb,        // stop it
}

/** The line a contact says now, from 0, or -1. `ticks`: half seconds the team has listened, this one too. */
stock int Rules_TalkLine(int ticks)
{
	return ticks > 0 && (ticks - 1) % RULES_TALK_TICKS == 0 ? (ticks - 1) / RULES_TALK_TICKS : -1;
}

/** The team has heard all `lines`. */
stock bool Rules_TalkDone(int ticks, int lines)
{
	return ticks > (lines - 1) * RULES_TALK_TICKS;
}

/**
 * One step of a team's bar: the rules of the `defuse` team contract, at RULES_NO_WIRE speed for a team that does not
 * know the wire. An empty zone slips back at the same speed for everybody.
 */
stock float Rules_DefuseStep(float held, float goal, int owners, int enemies, float elapsed, bool wire)
{
	return SideQuest_DefuseStep(held, goal, owners, enemies, owners > 0 && !wire ? elapsed * RULES_NO_WIRE : elapsed);
}

/** The team with a full bar: 0 RED, 1 BLU, or -1. Only one bar grows at a time, so two are never full at once. */
stock int Rules_Winner(float red, float blu, float goal)
{
	if (goal <= 0.0)
	{
		return -1;
	}
	if (red >= goal)
	{
		return 0;
	}
	return blu >= goal ? 1 : -1;
}

/** Is `pos` within `radius` of `at` and on its floor? */
stock bool Rules_InZone(const float pos[3], const float at[3], float radius)
{
	float dx = pos[0] - at[0], dy = pos[1] - at[1], dz = pos[2] - at[2];
	return dx * dx + dy * dy <= radius * radius && dz > -RULES_HEIGHT && dz < RULES_HEIGHT;
}

/** How full a bar is, 0 to 100. 100 only when it is full. */
stock int Rules_Percent(float held, float goal)
{
	if (goal <= 0.0 || held <= 0.0)
	{
		return 0;
	}
	return held >= goal ? 100 : RoundToFloor(held * 100.0 / goal);
}

/** "5:07". */
stock void Rules_Clock(int seconds, char[] out, int maxlen)
{
	int left = seconds < 0 ? 0 : seconds;
	FormatEx(out, maxlen, "%d:%02d", left / 60, left % 60);
}

/** Maps made for two teams with a base each. Arena, MvM, trade, jump and the rest are refused. */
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

/** Enough people for a run that pays: `least` of them, and at least one on each team to race against. */
stock bool Rules_EnoughPlayers(int red, int blu, int least)
{
	return red > 0 && blu > 0 && red + blu >= least;
}

/** Is a player of the winning side paid? They helped long enough and are on that team at the end. */
stock bool Rules_Paid(int help, int team, int winner)
{
	return winner >= 0 && team == winner && help >= RULES_HELP_TICKS;
}
