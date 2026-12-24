// titan-tf2loadout/pure.sp and titan/loadout-off (titantf/titan#1726).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include "harness.sp"
#include "../titan-tf2loadout/pure.sp"

public Plugin myinfo =
{
	name = "test-titan-tf2loadout",
	author = "Titan",
	description = "Tests for titan-tf2loadout's rules",
	version = "1.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-tf2loadout");
	Tests_Run("slots", Test_Slots);
	Tests_Run("use my own TF2 weapon", Test_OwnSlots);
	Tests_Run("looks", Test_Looks);
	Tests_Run("hats", Test_Hats);
	Tests_Run("drops", Test_Drops);
	Tests_Run("off", Test_Off);
	Tests_Run("changes", Test_Changes);
	Tests_End();
}

public void Test_Slots()
{
	AssertEq("primary", view_as<int>(Tf2L_SlotOf("primary")), view_as<int>(Tf2Slot_Primary));
	AssertEq("watch", view_as<int>(Tf2L_SlotOf("pda2")), view_as<int>(Tf2Slot_Pda2));
	AssertEq("hat", view_as<int>(Tf2L_SlotOf("cosmetic")), view_as<int>(Tf2Slot_Cosmetic));
	AssertEq("taunt", view_as<int>(Tf2L_SlotOf("taunt")), view_as<int>(Tf2Slot_Taunt));
	AssertEq("unknown", view_as<int>(Tf2L_SlotOf("action")), view_as<int>(Tf2Slot_None));
	AssertEq("empty", view_as<int>(Tf2L_SlotOf("")), view_as<int>(Tf2Slot_None));

	AssertEq("soldier secondary", Tf2L_WeaponSlot(3, 1), 1);
	AssertEq("engineer PDA stays", Tf2L_WeaponSlot(9, 5), -1);
	AssertEq("engineer toolbox stays", Tf2L_WeaponSlot(9, 4), -1);
	AssertEq("spy revolver", Tf2L_WeaponSlot(8, 1), 0);
	AssertEq("spy knife", Tf2L_WeaponSlot(8, 2), 2);
	AssertEq("spy sapper stays", Tf2L_WeaponSlot(8, 4), -1);
	AssertEq("spy disguise kit stays", Tf2L_WeaponSlot(8, 5), -1);
	AssertEq("spy watch", Tf2L_WeaponSlot(8, 6), 4);
	AssertEq("not for this class", Tf2L_WeaponSlot(1, -1), -1);

	AssertTrue("head", Tf2L_IsHatSlot(7));
	AssertTrue("misc", Tf2L_IsHatSlot(8));
	AssertTrue("misc2", Tf2L_IsHatSlot(10));
	AssertTrue("action is no hat", !Tf2L_IsHatSlot(9));
	AssertTrue("taunt is no hat", !Tf2L_IsHatSlot(11));
}

/** #1851: a slot in which the player wants their own weapon gets none of the loadout. */
public void Test_OwnSlots()
{
	AssertTrue("nothing chosen: filled", Tf2L_FillsSlot(0, 0) && Tf2L_FillsSlot(1, 0) && Tf2L_FillsSlot(2, 0));
	AssertTrue("own primary: not filled", !Tf2L_FillsSlot(0, 1));
	AssertTrue("own primary: the others are", Tf2L_FillsSlot(1, 1) && Tf2L_FillsSlot(2, 1));
	AssertTrue("own secondary and melee", Tf2L_FillsSlot(0, 6) && !Tf2L_FillsSlot(1, 6) && !Tf2L_FillsSlot(2, 6));
	AssertTrue("a Spy's watch is not one of the three", Tf2L_FillsSlot(4, 7));
	AssertTrue("no weapon slot", !Tf2L_FillsSlot(-1, 0));
	AssertEq("melee bit", Tf2L_SlotBit(2), 4);
	AssertEq("no bit for the watch", Tf2L_SlotBit(4), 0);
	AssertTrue("a watch is a weapon here", Tf2L_IsWeapon(Tf2Slot_Pda2));
	AssertTrue("a hat and a taunt are not", !Tf2L_IsWeapon(Tf2Slot_Cosmetic) && !Tf2L_IsWeapon(Tf2Slot_Taunt));
}

public void Test_Looks()
{
	AssertTrue("factory new", FloatAbs(Tf2L_Wear(1) - 0.2) < 0.001);
	AssertTrue("field-tested", FloatAbs(Tf2L_Wear(3) - 0.6) < 0.001);
	AssertTrue("battle scarred", FloatAbs(Tf2L_Wear(5) - 1.0) < 0.001);
	AssertTrue("no wear", FloatAbs(Tf2L_Wear(0) - 0.2) < 0.001);
	AssertTrue("too high", FloatAbs(Tf2L_Wear(9) - 1.0) < 0.001);
	AssertEq("no style", Tf2L_Style(-1, false), -1);
	AssertEq("australium is style 1", Tf2L_Style(-1, true), 1);
	AssertEq("own style", Tf2L_Style(2, false), 2);
	AssertEq("first style", Tf2L_Style(0, false), 0);
	AssertEq("unusual", Tf2L_Quality(701), 5);
	AssertEq("unique", Tf2L_Quality(0), 6);

	char effect[64];
	strcopy(effect, sizeof(effect), "utaunt_test_teamcolor_red");
	Tf2L_TeamEffect(effect, sizeof(effect), 3);
	AssertStrEq("BLU effect", effect, "utaunt_test_teamcolor_blue");
	Tf2L_TeamEffect(effect, sizeof(effect), 2);
	AssertStrEq("RED effect", effect, "utaunt_test_teamcolor_red");
	strcopy(effect, sizeof(effect), "utaunt_test");
	Tf2L_TeamEffect(effect, sizeof(effect), 3);
	AssertStrEq("one effect for both", effect, "utaunt_test");
}

public void Test_Hats()
{
	// 1 is a hat, 2 glasses, 4 a badge; each rules out its own place, the first also the glasses.
	int ours[TF2L_HATS] = { 1, 0, 0 };
	int oursGroup[TF2L_HATS] = { 3, 0, 0 };
	int own[4] = { 1, 2, 4, 8 };
	int ownGroup[4] = { 1, 2, 4, 8 };
	AssertTrue("same place", Tf2L_Clash(1, 1, 1, 1));
	AssertTrue("one way is enough", Tf2L_Clash(1, 3, 2, 2) && Tf2L_Clash(2, 2, 1, 3));
	AssertTrue("other place", !Tf2L_Clash(1, 1, 4, 4));
	AssertEq("no loadout hats: three own", Tf2L_KeepHats(ours, oursGroup, 0, own, ownGroup, 4), 7);
	AssertEq("one of ours: the two that fit", Tf2L_KeepHats(ours, oursGroup, 1, own, ownGroup, 4), 12);
	int three[TF2L_HATS] = { 16, 32, 64 };
	AssertEq("three of ours: none", Tf2L_KeepHats(three, three, 3, own, ownGroup, 4), 0);
}

public void Test_Drops()
{
	AssertTrue("backpack item", Tf2L_IsRealItem(1234, 5));
	AssertTrue("no number", !Tf2L_IsRealItem(0, 0));
	AssertTrue("invalid number", !Tf2L_IsRealItem(-1, -1));
	AssertTrue("ours", Tf2L_IsOurDrop(6, 42, 0, 0));
	AssertTrue("ours, unusual", Tf2L_IsOurDrop(5, 42, -1, -1));
	AssertTrue("player's own", !Tf2L_IsOurDrop(6, 42, 1234, 0));
	AssertTrue("stock weapon", !Tf2L_IsOurDrop(0, 42, 0, 0));
	AssertTrue("a robot's", !Tf2L_IsOurDrop(6, 0, 0, 0));
}

public void Test_Off()
{
	AssertTrue("normal", Tf2L_GivesIn(Tf2Slot_Primary, Pvp_OffFor(false, "", false, false, false)));
	AssertTrue("MvM", Tf2L_GivesIn(Tf2Slot_Primary, Pvp_OffFor(true, "", true, false, false)));
	AssertTrue("match: no weapons", !Tf2L_GivesIn(Tf2Slot_Melee, Pvp_OffFor(false, "", true, false, false)));
	AssertTrue("mode with its own weapons: none of ours", !Tf2L_GivesIn(Tf2Slot_Melee, PvpOff_Mode));
	AssertTrue("mode with its own weapons: hats", Tf2L_GivesIn(Tf2Slot_Cosmetic, PvpOff_Mode));
	AssertTrue("match: taunt", Tf2L_GivesIn(Tf2Slot_Taunt, PvpOff_Match));
	AssertTrue("Medieval: no guns", !Tf2L_GivesIn(Tf2Slot_Secondary, PvpOff_Medieval));
	AssertTrue("Medieval: melee", Tf2L_GivesIn(Tf2Slot_Melee, PvpOff_Medieval));
	AssertTrue("melee only: hats", Tf2L_GivesIn(Tf2Slot_Cosmetic, PvpOff_Melee));
}

public void Test_Changes()
{
	Tf2Item item;
	item.classType = 3;
	item.slot = Tf2Slot_Primary;
	item.defindex = 205;
	item.style = -1;
	int before = Tf2L_Sign(item);
	AssertEq("same", Tf2L_Sign(item), before);
	item.killstreak = 3;
	AssertTrue("killstreak", Tf2L_Sign(item) != before);
	item.killstreak = 0;
	item.paint2 = 255;
	AssertTrue("BLU paint", Tf2L_Sign(item) != before);
	item.paint2 = 0;
	item.spellCount = 1;
	item.spellAttrs[0] = 1009;
	item.spellValues[0] = 1.0;
	AssertTrue("spell", Tf2L_Sign(item) != before);
}
