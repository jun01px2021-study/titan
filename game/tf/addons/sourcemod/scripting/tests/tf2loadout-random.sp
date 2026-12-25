// The random loadout event of titan-tf2loadout (random_pure.sp, random_data.sp,
// titantf/titan#212). Part of test-titan-tf2loadout.sp.

public void Test_RandomTable()
{
	AssertEq("a name for each weapon", sizeof(g_sRandNames), Rand_Count());
	AssertEq("whole rows", sizeof(g_iRandWeapons) % RAND_COLUMNS, 0);
	int bad = 0;
	int twice = 0;
	for (int i = 0; i < Rand_Count(); i++)
	{
		int row = i * RAND_COLUMNS;
		int classType = g_iRandWeapons[row];
		int slot = g_iRandWeapons[row + 1];
		if (classType < 1 || classType >= RAND_CLASSES || Rand_SlotKind(slot) == Tf2Slot_None || g_iRandWeapons[row + 2] <= 0
			|| g_iRandWeapons[row + 2] == RAND_GUNSLINGER || g_sRandNames[i][0] == '\0')
		{
			bad++;
		}
		for (int j = i + 1; j < Rand_Count(); j++)
		{
			int other = j * RAND_COLUMNS;
			if (g_iRandWeapons[other] == classType && g_iRandWeapons[other + 2] == g_iRandWeapons[row + 2])
			{
				twice++;
			}
		}
	}
	AssertEq("a class, a slot and an item each", bad, 0);
	AssertEq("no weapon twice for a class", twice, 0);
	for (int classType = 1; classType < RAND_CLASSES; classType++)
	{
		AssertTrue("a primary weapon for each class", Rand_Pick(classType, 0, 0, 0) != 0);
		AssertTrue("a melee weapon for each class", Rand_Pick(classType, 2, 0, 0) != 0);
		AssertEq("a watch for Spies only", Rand_Pick(classType, 4, 0, 0) != 0, classType == 8);
		AssertEq("a second weapon for all but Spies", Rand_Pick(classType, 1, 0, 0) != 0, classType != 8);
	}
	char name[64];
	Rand_Name(200, name, sizeof(name));
	AssertStrEq("first name", name, "Scattergun");
	Rand_Name(589, name, sizeof(name));
	AssertStrEq("last name", name, "Eureka Effect");
	Rand_Name(1, name, sizeof(name));
	AssertStrEq("not in the table", name, "");
}

public void Test_RandomPick()
{
	AssertEq("the first", Rand_Pick(8, 4, 0, 0), 212);
	AssertEq("the last", Rand_Pick(8, 4, 0, 2), 60);
	AssertEq("round again", Rand_Pick(8, 4, 0, 3), 212);
	AssertEq("not the one they have", Rand_Pick(8, 4, 212, 0), 59);
	bool same = false;
	for (int roll = 0; roll < 20; roll++)
	{
		same = same || Rand_Pick(5, 1, 35, roll) == 35;
	}
	AssertTrue("never the same twice in a row", !same);
	AssertEq("a slot without weapons", Rand_Pick(1, 3, 0, 5), 0);
}

public void Test_RandomShares()
{
	AssertEq("full stays full", Rand_Share(32, 32, 200), 200);
	AssertEq("half stays half", Rand_Share(16, 32, 200), 100);
	AssertEq("nothing stays nothing", Rand_Share(0, 32, 200), 0);
	AssertEq("the last round stays", Rand_Share(1, 200, 16), 1);
	AssertEq("x1000 stats", Rand_Share(100000, 200000, 32000), 16000);
	AssertEq("a kind of ammo they had none of", Rand_Share(5, 0, 20), 20);

	AssertEq("the same health", Rand_Health(80, 125, 80, 125, false), 80);
	AssertEq("the same share", Rand_Health(100, 200, 100, 180, false), 90);
	AssertEq("overheal stays", Rand_Health(185, 125, 185, 125, true), 185);
	AssertEq("a free refill is taken back", Rand_Health(40, 125, 125, 125, true), 40);
	AssertEq("damage since the change counts", Rand_Health(100, 125, 60, 125, true), 60);
	AssertEq("healing since a direct change counts", Rand_Health(60, 125, 90, 125, false), 90);
	AssertEq("never dead of it", Rand_Health(2, 200, 1, 100, false), 1);
}

public void Test_RandomModes()
{
	AssertTrue("a normal map", !Rand_IsOffMode(""));
	AssertTrue("x1000", !Rand_IsOffMode("x1000"));
	AssertTrue("Slender Fortress", Rand_IsOffMode("slender-fortress"));
	AssertTrue("Dodgeball", Rand_IsOffMode("dodgeball"));
	AssertTrue("Freak Fortress", Rand_IsOffMode("freakfortress"));
	AssertTrue("Zombie Mod", Rand_IsOffMode("zombie-mod"));
	AssertTrue("Attack on Teufort", Rand_IsOffMode("attack-on-teufort"));
	AssertTrue("Bowling", Rand_IsOffMode("bowling"));
}
