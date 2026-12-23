// Tests of the effects of Unusual titles (#1449: titan-hud/unusual-pure.sp).
// Part of test-titan-hud.sp, which includes it.

void Test_UnusualParse()
{
	char system[UNUSUAL_SYSTEM_LEN];
	AssertEq("hat", Unusual_Parse("hat superrare_burning1", system, sizeof(system)), UNUSUAL_HAT);
	AssertStrEq("hat system", system, "superrare_burning1");
	AssertEq("taunt", Unusual_Parse("taunt utaunt_firework_teamcolor_red", system, sizeof(system)), UNUSUAL_TAUNT);
	AssertStrEq("taunt system", system, "utaunt_firework_teamcolor_red");
	AssertEq("weapon", Unusual_Parse("weapon weapon_unusual_hot_scattergun", system, sizeof(system)), UNUSUAL_WEAPON);
	static const char bad[][] = { "", "hat", "hat ", "superrare_burning1", "shoe superrare_burning1", "hat a b", "hat a;b" };
	for (int i = 0; i < sizeof(bad); i++)
	{
		AssertEq(bad[i], Unusual_Parse(bad[i], system, sizeof(system)), UNUSUAL_NONE);
		AssertStrEq("no system", system, "");
	}
	char small[8];
	AssertEq("too long for the buffer", Unusual_Parse("hat superrare_burning1", small, sizeof(small)), UNUSUAL_NONE);
}

static bool Near(float value, float expected)
{
	return FloatAbs(value - expected) < 0.01;
}

void Test_UnusualOffset()
{
	AssertEq("one offset for each effect", sizeof(g_flUnusualOffsets), sizeof(g_sUnusualSystems));
	// Luminous Shift lies flat; Dark Twilight stands about 120 units high on its point; Burning Flames burns up from it.
	AssertTrue("a flat taunt effect", Near(Unusual_Offset(UNUSUAL_TAUNT, "utaunt_luminousdrift_purple_parent"), 0.0));
	AssertTrue("a tall taunt effect", Near(Unusual_Offset(UNUSUAL_TAUNT, "utaunt_constellations_purple_parent"), -59.0));
	AssertTrue("a hat effect", Near(Unusual_Offset(UNUSUAL_HAT, "superrare_burning1"), -11.0));
	AssertTrue("a weapon effect", Near(Unusual_Offset(UNUSUAL_WEAPON, "weapon_unusual_hot_scattergun"), -6.0));
	AssertTrue("a taunt effect newer than the table", Near(Unusual_Offset(UNUSUAL_TAUNT, "utaunt_new"), -UNUSUAL_TAUNT_DROP));
	AssertTrue("a hat effect newer than the table", Near(Unusual_Offset(UNUSUAL_HAT, "unusual_new"), 0.0));
	AssertTrue("no effect", Near(Unusual_Offset(UNUSUAL_NONE, ""), 0.0));
}

void Test_UnusualHeight()
{
	AssertTrue("a flat effect is at the middle of the letters", Near(Unusual_Height(0.0, 92.0, 12.0), 96.8));
	AssertTrue("a tall one has its middle there", Near(Unusual_Height(-59.0, 92.0, 12.0), 37.8));
	AssertTrue("a giant's title: as far below the letters", Near(Unusual_Height(-59.0, 460.0, 60.0), 425.0));
	AssertTrue("a building's title", Near(Unusual_Height(-59.0, 36.0, 10.0), -19.0));
	AssertTrue("a gravestone or an icon, by its middle", Near(Unusual_Height(-11.0, 24.0, 0.0), 13.0));
}

void Test_UnusualStones()
{
	AssertEq("the first stone", Unusual_StoneSlot(130, 0, false), 130);
	AssertEq("its message", Unusual_StoneSlot(130, 0, true), 131);
	for (int stone = 0; stone < 12; stone++)
	{
		int slot = Unusual_StoneSlot(130, stone, false);
		int message = Unusual_StoneSlot(130, stone, true);
		AssertEq("stone of its slot", Unusual_StoneOf(130, slot), stone);
		AssertEq("stone of the message's slot", Unusual_StoneOf(130, message), stone);
		AssertTrue("which of the two", !Unusual_IsMessage(130, slot) && Unusual_IsMessage(130, message));
	}
}

void Test_UnusualNearest()
{
	float distance[5] = { 500.0, 100.0, -1.0, 300.0, 200.0 };
	bool shown[5];
	Unusual_Nearest(distance, shown, 5, 2);
	AssertTrue("the two nearest", !shown[0] && shown[1] && !shown[2] && !shown[3] && shown[4]);
	Unusual_Nearest(distance, shown, 5, 6);
	AssertTrue("under the limit all that may be seen", shown[0] && shown[1] && !shown[2] && shown[3] && shown[4]);

	float close[2] = { 100.0, 95.0 };
	bool keep[2] = { true, false };
	Unusual_Nearest(close, keep, 2, 1);
	AssertTrue("the one shown stays for a small difference", keep[0] && !keep[1]);
	close[1] = 50.0;
	Unusual_Nearest(close, keep, 2, 1);
	AssertTrue("a clearly nearer one takes over", !keep[0] && keep[1]);
}
