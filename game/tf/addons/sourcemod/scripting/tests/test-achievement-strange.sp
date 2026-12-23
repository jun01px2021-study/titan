// Tests of the strange display of the Idle server: ranks, the count to show, the text
// (game/server/plugins/achievement_strange/strange_pure.sp, titantf/titan#1754). Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../../../../../server/plugins/achievement_strange/strange_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: strange display",
	author = "Titan",
	description = "SourceMod tests of achievement_strange/strange_pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

#define SCATTERGUN 200
#define WRENCH     197

public void OnPluginStart()
{
	Tests_Begin("achievement-strange");
	Tests_Run("the tables", Test_Tables);
	Tests_Run("Strange_WeaponName", Test_Names);
	Tests_Run("Strange_RankOf", Test_Ranks);
	Tests_Run("Strange_Read", Test_Counts);
	Tests_Run("Strange_Text", Test_Text);
	Tests_Run("Strange_Text, strange parts", Test_Parts);
	Tests_End();
}

void Test_Tables()
{
	AssertEq("a type per weapon", sizeof(g_iStrangeWeaponTypes), sizeof(g_iStrangeWeaponIds));
	AssertEq("a name per weapon", sizeof(g_sStrangeWeaponNames), sizeof(g_iStrangeWeaponIds));
	AssertEq("a name per rank", sizeof(g_sStrangeRankNames), sizeof(g_iStrangeRankEnds));
	AssertEq("the lists end with the ranks", g_iStrangeListStart[sizeof(g_iStrangeListStart) - 1], sizeof(g_iStrangeRankEnds));
	bool rising = true;
	for (int i = 1; i < sizeof(g_iStrangeWeaponIds); i++)
	{
		rising = rising && g_iStrangeWeaponIds[i] > g_iStrangeWeaponIds[i - 1];
	}
	AssertTrue("weapons go up, so the search finds them", rising);
	rising = true;
	for (int i = 1; i < sizeof(g_iStrangeTypeIds); i++)
	{
		rising = rising && g_iStrangeTypeIds[i] > g_iStrangeTypeIds[i - 1];
	}
	AssertTrue("counters go up, so the search finds them", rising);
}

void Test_Names()
{
	char name[64];
	Strange_WeaponName(SCATTERGUN, name, sizeof(name));
	AssertStrEq("scattergun", name, "Scattergun");
	AssertEq("counts kills", Strange_WeaponType(SCATTERGUN), STRANGE_KILLS);
	Strange_WeaponName(999999, name, sizeof(name));
	AssertStrEq("newer than the table", name, "Weapon");
	AssertEq("newer than the table counts kills", Strange_WeaponType(999999), STRANGE_KILLS);
	AssertTrue("a wrench counts something of its own", Strange_TypeName(Strange_WeaponType(WRENCH), name, sizeof(name)));
	AssertStrEq("wrench", name, "Sentry Kills");
	AssertFalse("no such counter", Strange_TypeName(9999, name, sizeof(name)));
}

static void AssertRank(int count, const char[] rank, const char[] next)
{
	int after;
	int row = Strange_RankOf(STRANGE_KILLS, count, after);
	AssertStrEq(rank, g_sStrangeRankNames[row], rank);
	if (next[0] == '\0')
	{
		AssertEq("nothing after the top", after, -1);
		return;
	}
	AssertStrEq(next, g_sStrangeRankNames[after], next);
}

void Test_Ranks()
{
	AssertRank(0, "Strange", "Unremarkable");
	AssertRank(9, "Strange", "Unremarkable");
	AssertRank(10, "Unremarkable", "Scarcely Lethal");
	AssertRank(998, "Positively Inhumane", "Totally Ordinary");
	AssertRank(999, "Totally Ordinary", "Face-Melting");
	AssertRank(8499, "Australian", "Hale's Own");
	AssertRank(8500, "Hale's Own", "");
	AssertRank(250000, "Hale's Own", "");

	int next;
	int own = Strange_RankOf(5, 1, next);
	AssertEq("Spies Shocked goes by its own list", own, g_iStrangeListStart[1] + 1);
}

void Test_Counts()
{
	StrangeItem item;
	Strange_Start(item, 100);
	Strange_Kill(item, 10.0);
	AssertEq("a kill shows at once", item.shown, 101);
	Strange_Read(item, 100, 11.0);
	AssertEq("Steam is still behind", item.shown, 101);
	Strange_Read(item, 101, 14.0);
	AssertEq("Steam caught up", item.shown, 101);
	AssertTrue("Steam's count reaches the server", item.follows);

	Strange_Kill(item, 20.0);
	Strange_Read(item, 101, 20.0 + STRANGE_SETTLE);
	AssertEq("time to catch up", item.shown, 102);
	Strange_Read(item, 101, 21.0 + STRANGE_SETTLE);
	AssertEq("a kill Steam did not count goes", item.shown, 101);

	Strange_Read(item, 140, 100.0);
	AssertEq("Steam is ahead", item.shown, 140);
	AssertEq("this session", item.shown - item.first, 40);

	Strange_Start(item, 5);
	Strange_Kill(item, 10.0);
	Strange_Read(item, 5, 500.0);
	AssertEq("Steam's count never came, ours stays", item.shown, 6);
}

void Test_Text()
{
	char text[STRANGE_TEXT];
	int types[STRANGE_PARTS], counts[STRANGE_PARTS];
	StrangeItem item;
	Strange_Start(item, 1222);
	item.shown = 1234;
	Strange_Text(SCATTERGUN, STRANGE_KILLS, item, types, counts, 0, text, sizeof(text));
	AssertStrEq("between two ranks", text,
		"Face-Melting Scattergun\n\nKills: 1,234\nThis session: 12\n\nNext: Rage-Inducing at 1,500\n266 left");

	Strange_Start(item, 9000);
	Strange_Text(SCATTERGUN, STRANGE_KILLS, item, types, counts, 0, text, sizeof(text));
	AssertStrEq("at the top", text, "Hale's Own Scattergun\n\nKills: 9,000\nThis session: 0\n\nHighest rank");
}

void Test_Parts()
{
	char text[STRANGE_TEXT];
	int types[STRANGE_PARTS] = { 10, 9999, 11 };
	int counts[STRANGE_PARTS] = { 7, 5, 1500 };
	StrangeItem item;
	Strange_Start(item, 9000);
	Strange_Text(SCATTERGUN, STRANGE_KILLS, item, types, counts, STRANGE_PARTS, text, sizeof(text));
	AssertStrEq("parts below, an unknown one left out", text,
		"Hale's Own Scattergun\n\nKills: 9,000\nThis session: 0\n\nHighest rank\n\nScouts Killed: 7\nSnipers Killed: 1,500");

	char small[96];
	Strange_Text(SCATTERGUN, STRANGE_KILLS, item, types, counts, STRANGE_PARTS, small, sizeof(small));
	AssertStrEq("no room: whole lines only", small,
		"Hale's Own Scattergun\n\nKills: 9,000\nThis session: 0\n\nHighest rank\n\nScouts Killed: 7");
}
