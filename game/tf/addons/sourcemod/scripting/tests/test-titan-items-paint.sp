// Tests of the Paint Can rules (titan-items/paint-pure.sp, #1357): which can
// is the Custom Paint Can, which items are used like one, which item types a
// can paints, the menu row of a paintable item and the "Paint Color: ..." line
// of a can.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-items/paint-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-items paint",
	author = "Titan",
	description = "SourceMod tests of titan-items/paint-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-items-paint");
	Tests_Run("Paint_IsTool", Test_IsTool);
	Tests_Run("Paint_IsCustom", Test_IsCustom);
	Tests_Run("Paint_IsTarget", Test_IsTarget);
	Tests_Run("Paint_TargetLabel", Test_TargetLabel);
	Tests_Run("Paint_FallbackLine", Test_FallbackLine);
	Tests_End();
}

void Test_IsTool()
{
	AssertTrue("a paint can", Paint_IsTool("Paint Can"));
	AssertTrue("a title resizer", Paint_IsTool("Title Resizer"));
	AssertTrue("a naming tag", Paint_IsTool("Naming Tag"));
	AssertTrue("a description tag", Paint_IsTool("Description Tag"));
	AssertTrue("a strangifier", Paint_IsTool("Strangifier"));
	AssertTrue("a strange count transfer tool", Paint_IsTool("Strange Count Transfer Tool"));
	AssertTrue("a weapon repair kit", Paint_IsTool("Weapon Repair Kit"));
	AssertTrue("a weapon reinforcement kit", Paint_IsTool("Weapon Reinforcement Kit"));
	AssertFalse("a weapon", Paint_IsWeaponKit("Weapon"));
	AssertFalse("a chat name tag", Paint_IsTool("Name Tag"));
	AssertFalse("a title", Paint_IsTool("Player Title"));
}

void Test_IsCustom()
{
	AssertTrue("custom key", Paint_IsCustom("custom"));
	AssertTrue("any case, spaces trimmed", Paint_IsCustom(" Custom "));
	AssertFalse("a preset key", Paint_IsCustom("pink-as-hell"));
	AssertFalse("no key", Paint_IsCustom(""));
}

void Test_IsTarget()
{
	AssertTrue("player title", Paint_IsTarget("Player Title"));
	AssertTrue("name tag", Paint_IsTarget("Name Tag"));
	AssertTrue("limited name tag", Paint_IsTarget("Limited Name Tag"));
	AssertTrue("trail", Paint_IsTarget("Trail"));
	AssertTrue("backbling", Paint_IsTarget("Backbling"));
	AssertFalse("an emote", Paint_IsTarget("Emote"));
	AssertFalse("passive name tag", Paint_IsTarget("Passive Name Tag"));
	AssertFalse("a paint can", Paint_IsTarget("Paint Can"));
	AssertFalse("a weapon", Paint_IsTarget("Weapon"));
}

void Test_TargetLabel()
{
	char label[128];
	Paint_TargetLabel("Name Tag", "Name Tag: Black Knight", label, sizeof(label));
	AssertStrEq("name tag prefix taken off", label, "Name Tag: Black Knight");
	Paint_TargetLabel("Limited Name Tag", "Limited Name Tag: *Winter*", label, sizeof(label));
	AssertStrEq("limited prefix and stars taken off", label, "Name Tag: Winter");
	Paint_TargetLabel("Player Title", "The Unbreakable", label, sizeof(label));
	AssertStrEq("title", label, "Title: The Unbreakable");
	Paint_TargetLabel("Trail", "Trail: Rainbow", label, sizeof(label));
	AssertStrEq("trail", label, "Trail: Rainbow");
	Paint_TargetLabel("Backbling", "Oil Drum", label, sizeof(label));
	AssertStrEq("backbling", label, "Backbling: Oil Drum");
}

void Test_FallbackLine()
{
	char line[128];
	Paint_FallbackLine("Paint Can: Pink as Hell", line, sizeof(line));
	AssertStrEq("prefixed name", line, "Paint Color: Pink as Hell");
	Paint_FallbackLine("Team Spirit Paint Can", line, sizeof(line));
	AssertStrEq("suffixed name", line, "Paint Color: Team Spirit");
	Paint_FallbackLine("Custom Paint Can", line, sizeof(line));
	AssertStrEq("custom can", line, "Paint Color: Custom");
}
