// titan-missions: the rules of "Titan.TF says" (#1245, #215) with no game
// state: which action is called next, which call is a trap, what a move means
// for a player and when the game is over. Tested alone by
// tests/test-titan-missions-sq-simon.sp. Everything is `stock`.
//
// SQ_SIMON_CALLS calls, one after the other. A real call starts with
// "Titan.TF says": do it before the call closes, or you are out. A trap has
// the action only: whoever does it is out. Any other move never matters.

#define SQ_SIMON_TAUNT 0
#define SQ_SIMON_CROUCH 1
#define SQ_SIMON_JUMP 2
#define SQ_SIMON_MELEE 3
#define SQ_SIMON_ACTIONS 4
#define SQ_SIMON_NO_ACTION -1

#define SQ_SIMON_CALLS 6
#define SQ_SIMON_LEAD 5.0       // seconds to get ready
#define SQ_SIMON_WINDOW 4.0     // seconds a call is open
#define SQ_SIMON_BREAK 1.0      // seconds between two calls
#define SQ_SIMON_TAUNT_MORE 2.5 // more after a taunt call: a taunt holds the player in place
#define SQ_SIMON_GRACE 0.7      // a move this soon after a trap began was meant for something else
#define SQ_SIMON_TRAP_PERCENT 40

// What a player's input means for the open call.
#define SQ_SIMON_NOTHING 0
#define SQ_SIMON_FOLLOWED 1
#define SQ_SIMON_FOOLED 2

#define SQ_SIMON_UNSEEN -1 // the actions of a player who is dead or not read yet

/** The next action, never `last` again; `roll` is any number from 0 up. */
stock int SideQuest_SimonAction(int last, int roll)
{
	if (last < 0 || last >= SQ_SIMON_ACTIONS)
	{
		return roll % SQ_SIMON_ACTIONS;
	}
	return (last + 1 + roll % (SQ_SIMON_ACTIONS - 1)) % SQ_SIMON_ACTIONS;
}

/**
 * Is call `index` (from 0) a trap? Never the first one and never two in a row.
 * With no trap so far (`traps`) the last but one is. `roll` is 0 to 99.
 */
stock bool SideQuest_SimonTrap(int index, bool lastTrap, int traps, int roll)
{
	if (index <= 0 || lastTrap)
	{
		return false;
	}
	if (traps == 0 && index == SQ_SIMON_CALLS - 2)
	{
		return true;
	}
	return roll < SQ_SIMON_TRAP_PERCENT;
}

/** What a player does now as one bit an action (1 << SQ_SIMON_*). */
stock int SideQuest_SimonActions(bool taunts, bool crouches, bool jumps, bool melee)
{
	return (taunts ? 1 << SQ_SIMON_TAUNT : 0) | (crouches ? 1 << SQ_SIMON_CROUCH : 0)
		| (jumps ? 1 << SQ_SIMON_JUMP : 0) | (melee ? 1 << SQ_SIMON_MELEE : 0);
}

/**
 * What a player's input means while `called` is open: `before` and `now` are
 * their actions (SideQuest_SimonActions) at the last and this read, `since` the
 * seconds the call is open. A real call also counts for someone who crouches,
 * taunts or holds the melee weapon already; a jump must be a new one. A trap
 * takes a new move only, after SQ_SIMON_GRACE.
 */
stock int SideQuest_SimonMove(int called, bool trap, int before, int now, float since)
{
	int bit = 1 << called;
	if (now == SQ_SIMON_UNSEEN || (now & bit) == 0)
	{
		return SQ_SIMON_NOTHING;
	}
	bool fresh = before != SQ_SIMON_UNSEEN && (before & bit) == 0;
	if (trap)
	{
		return fresh && since >= SQ_SIMON_GRACE ? SQ_SIMON_FOOLED : SQ_SIMON_NOTHING;
	}
	return fresh || called != SQ_SIMON_JUMP ? SQ_SIMON_FOLLOWED : SQ_SIMON_NOTHING;
}

/** Is a player still in when a call closes? A trap needs nothing, a real call needs the move. */
stock bool SideQuest_SimonStays(bool trap, bool followed)
{
	return trap || followed;
}

/** Seconds from the end of a call of `action` to the next one. */
stock float SideQuest_SimonBreak(int action)
{
	return action == SQ_SIMON_TAUNT ? SQ_SIMON_BREAK + SQ_SIMON_TAUNT_MORE : SQ_SIMON_BREAK;
}

/** -1 nobody is left, 1 the calls are over (or the clock ran out) with someone in, 0 it goes on. */
stock int SideQuest_SimonResult(int standing, int closed, bool timeUp)
{
	if (standing <= 0)
	{
		return -1;
	}
	return closed >= SQ_SIMON_CALLS || timeUp ? 1 : 0;
}

/** "Titan.TF says: jump!", and "Jump!" for a trap. */
stock void SideQuest_SimonCall(int action, bool trap, char[] out, int maxlen)
{
	static const char says[SQ_SIMON_ACTIONS][] = { "taunt", "crouch", "jump", "pull out your melee weapon" };
	if (!trap)
	{
		FormatEx(out, maxlen, "Titan.TF says: %s!", says[action]);
		return;
	}
	FormatEx(out, maxlen, "%s!", says[action]);
	out[0] = CharToUpper(out[0]);
}
