// Tests of the item name plural (include/titan/common/plural.inc) and of the
// combined reward lines (titan-challenges/rewards-pure.sp), #1463. The plural
// cases are also in packages/contracts/src/plural.test.ts.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/plural>

#include "harness.sp"
#include "../titan-challenges/rewards-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: plural",
	author = "Titan",
	description = "SourceMod tests of item name plurals and combined reward lines",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-plural");
	Tests_Run("Titan_Plural", Test_Plural);
	Tests_Run("Rewards_Merge", Test_Merge);
	Tests_End();
}

void Test_Plural()
{
	static const char cases[][][] = {
		{ "Mystery Box", "Mystery Boxes" },
		{ "Lunch", "Lunches" },
		{ "Supply", "Supplies" },
		{ "Golden Key", "Golden Keys" },
		{ "Boots", "Boots" },
		{ "Stack of Chests", "Stacks of Chests" },
		{ "Basket of Eggs", "Baskets of Eggs" },
		{ "Reanimator", "Reanimators" },
		{ "Blow Kiss", "Blow Kisses" },
		{ "Titan Plus Access Pass", "Titan Plus Access Passes" },
		{ "Change Class", "Change Classes" },
		{ "Hot Potato", "Hot Potatoes" },
		{ "Golden Fez", "Golden Fezzes" },
		{ "Maple Leaf", "Maple Leaves" },
		{ "Pocket Knife", "Pocket Knives" },
		{ "Snowman", "Snowmen" },
		{ "Talisman", "Talismans" },
		{ "Paint Can: Ember", "Paint Cans: Ember" },
		{ "Legend Egg III", "Legend Eggs III" },
		{ "Winter Chest 2017", "Winter Chests 2017" },
		{ "Hat (Blue)", "Hats (Blue)" },
		{ "XP", "XP" },
		{ "Australium Gold", "Australium Gold" },
		{ "Gold ★★", "Gold ★★" },
		{ "10 Sets", "10 Sets" },
		{ "The Trial", "The Trial" },
		{ "MYSTERY BOX", "MYSTERY BOXES" },
		{ "SUPPLY CRATE", "SUPPLY CRATES" },
		{ "REM", "REMs" },
		{ "Fiancé", "Fiancés" },
		{ "", "" }
	};
	char out[64];
	for (int i = 0; i < sizeof(cases); i++)
	{
		Titan_Plural(cases[i][0], out, sizeof(out));
		AssertStrEq(cases[i][0], out, cases[i][1]);
	}
}

void Test_Merge()
{
	ArrayList lines = new ArrayList(sizeof(RewardLine));
	RewardLine box;
	strcopy(box.itemId, sizeof(box.itemId), "box");
	strcopy(box.label, sizeof(box.label), "2 Epic Mystery Boxes");
	strcopy(box.many, sizeof(box.many), "Epic Mystery Boxes");
	box.quantity = 2;
	box.payouts = 1;
	Rewards_Merge(lines, box);
	Rewards_Merge(lines, box);
	AssertEq("two challenges make one line", lines.Length, 1);
	RewardLine got;
	lines.GetArray(0, got);
	AssertEq("with the sum", got.quantity, 4);
	AssertEq("from both", got.payouts, 2);

	box.setBonus = true;
	Rewards_Merge(lines, box);
	AssertEq("a set bonus is its own line", lines.Length, 2);

	RewardLine plus;
	strcopy(plus.label, sizeof(plus.label), "1 month of Titan+");
	plus.payouts = 1;
	Rewards_Merge(lines, plus);
	Rewards_Merge(lines, plus);
	AssertEq("a reward without an item is never summed", lines.Length, 4);
	delete lines;
}
