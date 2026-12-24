// titan-tf2loadout: pure rules of what a Strange item counts by itself (#1911):
// a Medi Gun its ÜberCharges, a Sapper the buildings it sapped, most weapons
// their kills. The site says which item counts what (strange-counters.ts); TF2's
// ranks for it are here. No game state; tests in tests/test-titan-tf2loadout.sp.

/** What an item counts by itself, by TF2's numbers. Its kills are TF2L_KILLS. */
#define TF2L_UBERS      1
#define TF2L_ASSISTS    2
#define TF2L_SENTRY     3
#define TF2L_SODDEN     4
#define TF2L_SHOCKED    5
#define TF2L_HEADS      6
#define TF2L_HUMILIATED 7
#define TF2L_FEIGNED    9
#define TF2L_SAPPED     24
#define TF2L_TICKLED    25
#define TF2L_STOMPED    26
#define TF2L_EATEN      50
#define TF2L_BANNERS    51
#define TF2L_CLOAKED    58
#define TF2L_TELEPORTED 60
#define TF2L_POINTS     64
#define TF2L_DONKS      65
#define TF2L_WHIPPED    66
#define TF2L_WRANGLED   86

/** Ranks above the first one, "Strange". */
#define TF2L_RANKS 20

/** Heads, humiliations and stomps are kills under another name: one count for all of them, the item's kills. */
int Tf2L_CountType(int type)
{
	return type == TF2L_HEADS || type == TF2L_HUMILIATED || type == TF2L_STOMPED ? TF2L_KILLS : type;
}

/** An item counts this by itself; else it is a Strange Part's. */
bool Tf2L_IsOwnCounter(int type)
{
	static const int types[] = {
		TF2L_KILLS, TF2L_UBERS, TF2L_ASSISTS, TF2L_SENTRY, TF2L_SODDEN, TF2L_SHOCKED, TF2L_HEADS, TF2L_HUMILIATED, TF2L_FEIGNED,
		TF2L_SAPPED, TF2L_TICKLED, TF2L_STOMPED, TF2L_EATEN, TF2L_BANNERS, TF2L_CLOAKED, TF2L_TELEPORTED, TF2L_POINTS, TF2L_DONKS,
		TF2L_WHIPPED, TF2L_WRANGLED
	};
	for (int i = 0; i < sizeof(types); i++)
	{
		if (types[i] == type)
		{
			return true;
		}
	}
	return false;
}

/**
 * The weapon slot of a Spy's Sapper and an Engineer's Construction PDA, else -1. The player keeps their own there
 * (Tf2L_WeaponSlot) and it gets the look and the counts of the loadout's.
 */
int Tf2L_DressSlot(int classType, int loadoutSlot)
{
	if (classType == 8 && loadoutSlot == 4)
	{
		return 1;
	}
	return classType == 9 && loadoutSlot == 5 ? 3 : -1;
}

/**
 * Which of the item's three places for a count this counter takes: its number in the list, but the teleports of a PDA
 * always the third. TF2's second one there is health from dispensers, which nothing here counts, so it stays empty.
 */
int Tf2L_CounterPlace(int number, int type)
{
	return type == TF2L_TELEPORTED ? 2 : number;
}

/** Which of TF2's ladders of ranks this counter has. */
static int Tf2L_Ladder(int type)
{
	switch (type)
	{
		case TF2L_SAPPED: return 1;
		case TF2L_CLOAKED: return 2;
		case TF2L_STOMPED: return 3;
		case TF2L_SHOCKED: return 4;
		case TF2L_POINTS: return 5;
		case TF2L_TICKLED: return 6;
	}
	return 0;
}

/** TF2's rank for so many: 0 Strange, 1 the next, ... 20 the last one. `type`: the item's first counter. */
int Tf2L_Rank(int count, int type = TF2L_KILLS)
{
	static const int from[][TF2L_RANKS] = {
		{ 10, 25, 45, 70, 100, 135, 175, 225, 275, 350, 500, 750, 999, 1000, 1500, 2500, 5000, 7500, 7616, 8500 },
		{ 3, 9, 15, 21, 30, 42, 54, 69, 84, 105, 150, 225, 299, 300, 450, 750, 1500, 2250, 2345, 2550 },
		{ 200, 500, 900, 1337, 2000, 2700, 3500, 4500, 5500, 7000, 9000, 12000, 16000, 21337, 35000, 58007, 90000, 120000, 140000, 160000 },
		{ 1, 3, 5, 7, 10, 14, 18, 23, 28, 35, 50, 75, 99, 100, 150, 250, 500, 750, 784, 850 },
		{ 1, 3, 5, 7, 10, 14, 18, 23, 28, 35, 50, 75, 99, 100, 150, 250, 500, 750, 784, 850 },
		{ 15, 30, 50, 75, 100, 135, 175, 250, 375, 500, 725, 1000, 1500, 2000, 2750, 4000, 5500, 7500, 10000, 15000 },
		{ 10, 25, 45, 70, 100, 135, 175, 225, 275, 350, 500, 749, 750, 1000, 1500, 2500, 5000, 7500, 7923, 8500 }
	};
	int ladder = Tf2L_Ladder(type);
	int rank = 0;
	while (rank < TF2L_RANKS && count >= from[ladder][rank])
	{
		rank++;
	}
	return rank;
}

/** The name of that rank in TF2's language files. */
void Tf2L_RankToken(int type, int rank, char[] token, int maxlen)
{
	static const char names[][] = {
		"KillEaterRank", "KillEater_SapperRank", "KillEater_TimeCloakedRank", "KillEater_ManTreadsRank",
		"KillEater_BackstabsAbsorbed", "KillEater_PointsScored", "KillEater_HolidayPunchRank"
	};
	FormatEx(token, maxlen, "#%s%d", names[Tf2L_Ladder(type)], rank);
}
