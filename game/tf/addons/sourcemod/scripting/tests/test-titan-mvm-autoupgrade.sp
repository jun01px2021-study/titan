// Tests of the upgrade names and the packing of the auto-upgrade hint (titan-mvm/autoupgrade-names.sp,
// #1327): readable names, the fallback, and pages that never cut or drop an upgrade. Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/autoupgrade-names.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm auto-upgrade hint",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/autoupgrade-names.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-autoupgrade");
	Tests_Run("AutoName_Of", Test_Names);
	Tests_Run("AutoHint_Add", Test_Pages);
	Tests_End();
}

void Test_Names()
{
	char name[AUTO_NAME_LEN];
	AutoName_Of("dmg taken from bullets reduced", name, sizeof(name));
	AssertTrue("resistance", StrEqual(name, "bullet resistance"));
	AutoName_Of("REPAIR rate increased", name, sizeof(name));
	AssertTrue("any case", StrEqual(name, "repair speed"));
	AutoName_Of("Some_new Attribute", name, sizeof(name));
	AssertTrue("fallback", StrEqual(name, "some new attribute"));
}

void Test_Pages()
{
	char page[168], part[AUTO_NAME_LEN];
	int line = 0, lines = 0, added = 0;
	AssertTrue("first", AutoHint_Add(page, sizeof(page), "damage x4", line, lines));
	AssertTrue("second", AutoHint_Add(page, sizeof(page), "health regen x5", line, lines));
	AssertTrue("one line", StrEqual(page, "damage x4, health regen x5"));
	AssertEq("line length", line, 26);
	strcopy(part, sizeof(part), "bullet resistance x3");
	AssertTrue("wraps", AutoHint_Add(page, sizeof(page), part, line, lines));
	AssertTrue("new line", StrEqual(page, "damage x4, health regen x5,\nbullet resistance x3"));
	AssertEq("two lines", lines, 2);
	while (added < 20 && AutoHint_Add(page, sizeof(page), part, line, lines))
	{
		added++;
	}
	AssertEq("full after three lines", added, 3);
	AssertEq("three lines", lines, AUTO_HINT_LINES);
	AssertTrue("last one whole", StrEqual(page[strlen(page) - strlen(part)], part));
}
