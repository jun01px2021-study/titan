// Stateful parts of the LawFilter (owned by quests-law, companion of the
// frozen include/titan/law.inc). law.inc compiles and evaluates the whole stateless
// filter; this file adds the counters every consumer of Titan_OnLaw
// (titan-quests, titan-missions, titan-challenges, titan-contracts) keeps per
// objective:
//
//   streak     (legacy `onelife;N` / `oneround;N`): an event counts once more
//              than N points were made in the current life / round; the
//              in-life counter then restarts (legacy Client_CheckLaw).
//   timer      (legacy `timer;N;S`): an event counts once more than N points
//              were made inside a window of S seconds (window starts at the
//              first point and restarts when it ran out).
//   startTimer (legacy `stimer;N;S`): like timer, but the only window is the
//              first S seconds of the round, and it can count once per round.
//
// Stacked parts (#1003, "5 kills in one life within 1 minute"): the event counts
// when it passes every part at once, and only then do they all restart.
//
// Lifecycle (all fired by titan-law through Titan_OnLaw):
//   LAW_INTERNAL_SPAWN / LAW_INTERNAL_DEATH (client = the player) → LawState_OnLife
//   LAW_INTERNAL_ROUNDSTART / LAW_INTERNAL_ROUNDEND (client = every human) → LawState_OnRound
#if defined _titan_lawextra_included
 #endinput
#endif
#define _titan_lawextra_included

#include <titan/law>

/** Fired by titan-law at teamplay_round_start / mvm_begin_wave for every human. */
#define LAW_INTERNAL_ROUNDSTART "internal_roundstart"

#define LAW_STREAK_NONE 0
#define LAW_STREAK_ONELIFE 1
#define LAW_STREAK_ONEROUND 2

enum struct LawExtra
{
	int streakKind;
	int streakMax;
	int timerCount;
	int timerSeconds;          // 0 = no timer
	int startCount;
	int startSeconds;          // 0 = no start timer
}

enum struct LawState
{
	int counter;
	int timerCounter;
	float timerStart;
	int startCounter;
	bool startRan;
}

stock static int LawExtra_GetInt(JSONObject obj, const char[] key)
{
	if (obj == null || !obj.HasKey(key))
	{
		return 0;
	}
	int value = obj.GetInt(key);
	if (value == 0)
	{
		value = RoundToFloor(obj.GetFloat(key));
	}
	return value;
}

stock static JSONObject LawExtra_GetObject(JSONObject parent, const char[] key)
{
	if (parent == null || !parent.HasKey(key))
	{
		return null;
	}
	return view_as<JSONObject>(parent.Get(key));
}

/** Compile the stateful parts of a normalised LawFilter. `filter` stays owned by the caller. */
stock void Law_CompileExtra(JSONObject filter, LawExtra out)
{
	out.streakKind = LAW_STREAK_NONE;
	out.streakMax = 0;
	out.timerCount = 0;
	out.timerSeconds = 0;
	out.startCount = 0;
	out.startSeconds = 0;
	if (filter == null)
	{
		return;
	}
	char text[LAW_NAME_LEN];
	JSONObject obj = LawExtra_GetObject(filter, "streak");
	if (obj != null)
	{
		obj.GetString("kind", text, sizeof(text));
		out.streakKind = StrEqual(text, "oneround") ? LAW_STREAK_ONEROUND : LAW_STREAK_ONELIFE;
		out.streakMax = LawExtra_GetInt(obj, "max");
		delete obj;
	}
	obj = LawExtra_GetObject(filter, "timer");
	if (obj != null)
	{
		out.timerCount = LawExtra_GetInt(obj, "count");
		out.timerSeconds = LawExtra_GetInt(obj, "seconds");
		delete obj;
	}
	obj = LawExtra_GetObject(filter, "startTimer");
	if (obj != null)
	{
		out.startCount = LawExtra_GetInt(obj, "count");
		out.startSeconds = LawExtra_GetInt(obj, "seconds");
		delete obj;
	}
}

/** True when the filter has a part that needs per-objective state. */
stock bool Law_ExtraIsStateful(LawExtra x)
{
	return x.streakKind != LAW_STREAK_NONE || x.timerSeconds > 0 || x.startSeconds > 0;
}

stock void LawState_Reset(LawState st)
{
	st.counter = 0;
	st.timerCounter = 0;
	st.timerStart = 0.0;
	st.startCounter = 0;
	st.startRan = false;
}

/**
 * The player spawned or died: one-life streaks restart, and with them the window
 * of a timer stacked on one (#1003), so a set is made in one life AND in time.
 */
stock void LawState_OnLife(LawExtra x, LawState st)
{
	if (x.streakKind == LAW_STREAK_ONELIFE)
	{
		st.counter = 0;
		st.timerCounter = 0;
		st.timerStart = 0.0;
	}
}

/** A round started or ended: timers and one-round streaks restart. */
stock void LawState_OnRound(LawExtra x, LawState st)
{
	st.timerCounter = 0;
	st.timerStart = 0.0;
	st.startCounter = 0;
	st.startRan = false;
	if (x.streakKind == LAW_STREAK_ONEROUND)
	{
		st.counter = 0;
	}
}

/**
 * Stateful gate for one matching event of `points` (call it only after the stateless
 * filter matched). `roundStart` is the GetGameTime() of the current round start.
 * Updates `st`; returns true when the event counts.
 */
stock bool Law_StateAccept(LawExtra x, LawState st, int points, float roundStart)
{
	bool pass = true;
	float now = GetGameTime();
	if (x.streakKind != LAW_STREAK_NONE)
	{
		st.counter += points;
		pass = st.counter > x.streakMax;
	}
	if (x.timerSeconds > 0)
	{
		if (st.timerStart <= 0.0 || now - st.timerStart > float(x.timerSeconds))
		{
			st.timerStart = now;
			st.timerCounter = 0;
		}
		st.timerCounter += points;
		pass = pass && st.timerCounter > x.timerCount;
	}
	if (x.startSeconds > 0)
	{
		if (st.startRan || now - roundStart > float(x.startSeconds))
		{
			pass = false;
		}
		else
		{
			st.startCounter += points;
			pass = pass && st.startCounter > x.startCount;
		}
	}
	if (pass)
	{
		LawState_Reset(st);
		st.startRan = x.startSeconds > 0;
	}
	return pass;
}
