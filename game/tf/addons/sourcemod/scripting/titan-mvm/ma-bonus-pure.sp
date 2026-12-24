// titan-mvm: the rules of the buff briefcase (ma-bonus.sp, #1792), with no entity or player in
// them. Tested in tests/test-titan-mvm-ma-bonus.sp.

#define MA_BONUS_TAKE 64.0     // a defender this close (flat) takes it
#define MA_BONUS_TAKE_UP 80.0  // and this close up or down
#define MA_BONUS_AURA 600.0    // the team buffs reach this far from the taker
#define MA_BONUS_RETRY 10.0    // seconds until another try after no free spot

enum
{
	MaBonus_Self = 0,
	MaBonus_Aura,
	MaBonus_Guard,
	MaBonus_Count,
}

/** What a tick does with the briefcase. */
enum MaBonusStep
{
	MaBonusStep_Wait = 0,
	MaBonusStep_Place,   // none is out and it is time
	MaBonusStep_Take,    // one is out: a defender may take it
	MaBonusStep_Expire,  // nobody took it in time
	MaBonusStep_Yield,   // the supply side quest brought its own briefcase
}

stock const char g_sMaBonusNames[MaBonus_Count][] =
{
	"crits for whoever takes it",
	"mini-crits and speed for the team nearby",
	"defense and healing for the team nearby",
};

/** Maps with their own buff intel: Machine Attacks, by its short and its long prefix. */
stock bool MaBonus_OwnIntel(const char[] map)
{
	return StrContains(map, "mvm_ma_", false) != -1 || StrContains(map, "mvm_machine_attacks_", false) != -1;
}

/** `out`: ours lies on the map. `supply`: the supply quest's does. `next`, `gone`: game times. */
stock MaBonusStep MaBonus_Step(bool out, bool supply, float now, float next, float gone)
{
	if (out)
	{
		if (supply)
		{
			return MaBonusStep_Yield;
		}
		return now >= gone ? MaBonusStep_Expire : MaBonusStep_Take;
	}
	return !supply && now >= next ? MaBonusStep_Place : MaBonusStep_Wait;
}

/** A player at `player` (their feet) stands on the briefcase at `box`. */
stock bool MaBonus_Touches(const float player[3], const float box[3])
{
	float x = player[0] - box[0];
	float y = player[1] - box[1];
	return FloatAbs(player[2] - box[2]) <= MA_BONUS_TAKE_UP && x * x + y * y <= MA_BONUS_TAKE * MA_BONUS_TAKE;
}

/** The buff reaches a teammate at `mate`; the taker always has it. */
stock bool MaBonus_Reaches(int type, bool taker, const float from[3], const float mate[3])
{
	return taker || (type != MaBonus_Self && GetVectorDistance(from, mate) <= MA_BONUS_AURA);
}
