// Part of test-titan-robotweapons.sp: a weapon taken off stays off (#1851,
// titan-robotweapons/own-rules.sp).

void Test_OwnChoice()
{
	int used = 0;
	for (int classType = 1; classType <= OWN_CLASSES; classType++)
	{
		for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
		{
			int bit = Own_Bit(classType, slot);
			AssertTrue("each class and slot has a bit of its own", bit != 0 && (used & bit) == 0);
			used |= bit;
		}
	}
	AssertEq("all of them", used, OWN_ALL);
	AssertEq("no class", Own_Bit(0, 0), 0);
	AssertEq("no such class", Own_Bit(10, 0), 0);
	AssertEq("no such slot", Own_Bit(3, 3), 0);

	int choice = Own_With(0, 3, 0, true);
	choice = Own_With(choice, 3, 2, true);
	choice = Own_With(choice, 7, 1, true);
	AssertEq("Soldier: primary and melee", Own_SlotsOf(choice, 3), 5);
	AssertEq("Pyro: secondary", Own_SlotsOf(choice, 7), 2);
	AssertEq("Heavy: none", Own_SlotsOf(choice, 6), 0);
	AssertEq("not in the game yet", Own_SlotsOf(choice, 0), 0);
	AssertEq("twice is once", Own_With(choice, 3, 0, true), choice);
	choice = Own_With(choice, 3, 0, false);
	AssertEq("Soldier: only melee now", Own_SlotsOf(choice, 3), 4);
	AssertEq("Pyro stays", Own_SlotsOf(choice, 7), 2);

	// As the cookie keeps it.
	char value[16];
	IntToString(OWN_ALL, value, sizeof(value));
	AssertEq("the cookie holds every choice", StringToInt(value), OWN_ALL);
}

/** The choice moves from the cookie of a server to the account (#668). */
void Test_OwnAccount()
{
	AssertEq("the first visit: both count", Own_Merge(5, 2, false), 7);
	AssertEq("the first visit without a choice here", Own_Merge(0, 2, false), 2);
	AssertEq("after that the account is right", Own_Merge(5, 2, true), 2);
	AssertEq("also when it has none", Own_Merge(5, 0, true), 0);
	AssertEq("no bits that are no slot", Own_Merge(0, -1, true), OWN_ALL);

	char value[16];
	Own_ToCookie(OWN_ALL, true, value, sizeof(value));
	AssertEq("the longest one fits", StringToInt(value), OWN_ALL);
	AssertTrue("on the account", Own_IsMoved(value));
	Own_ToCookie(5, false, value, sizeof(value));
	AssertEq("not sent yet", StringToInt(value), 5);
	AssertFalse("so it goes there later", Own_IsMoved(value));
	AssertFalse("a cookie from before #668", Own_IsMoved("134217727"));
	AssertFalse("no choice yet", Own_IsMoved(""));
}

void Test_OwnFill()
{
	AssertEq("nothing", view_as<int>(Own_FillOf(false, false, false, false)), view_as<int>(OwnFill_Own));
	AssertEq("TF2 loadout", view_as<int>(Own_FillOf(false, false, false, true)), view_as<int>(OwnFill_Tf2));
	AssertEq("a pick goes over the TF2 loadout", view_as<int>(Own_FillOf(false, false, true, true)), view_as<int>(OwnFill_Pick));
	AssertEq("a robot weapon goes over both", view_as<int>(Own_FillOf(false, true, true, true)), view_as<int>(OwnFill_Held));
	AssertEq("own: no pick and no TF2 loadout", view_as<int>(Own_FillOf(true, false, true, true)), view_as<int>(OwnFill_Own));
	AssertEq("own, then picked one up", view_as<int>(Own_FillOf(true, true, true, true)), view_as<int>(OwnFill_Held));
}

void Test_OwnSite()
{
	AssertTrue("taken off", Own_IsTakenOff(true, true, false));
	AssertFalse("still picked", Own_IsTakenOff(true, true, true));
	AssertFalse("never picked: a robot weapon from the ground stays", Own_IsTakenOff(true, false, false));
	AssertFalse("another preset takes nothing from the hands", Own_IsTakenOff(false, true, false));
	AssertTrue("a new pick", Own_IsNewPick(true, false, true));
	AssertFalse("picked before", Own_IsNewPick(true, true, true));
	AssertFalse("another preset is no new pick", Own_IsNewPick(false, false, true));

	AssertTrue("another weapon in TF2", Own_IsChanged(3, 205, 3, 228));
	AssertFalse("the same weapon", Own_IsChanged(3, 205, 3, 205));
	AssertFalse("another class", Own_IsChanged(3, 205, 7, 208));
	AssertFalse("the first spawn", Own_IsChanged(0, 0, 3, 205));
}
