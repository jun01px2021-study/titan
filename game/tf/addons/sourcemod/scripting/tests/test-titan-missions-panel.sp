// Tests of the team contract's side panel (titan-missions/panel-pure.sp,
// #1588): the exact text, no double gap, and the longest one fits a page.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/panel-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions side panel",
	author = "Titan",
	description = "SourceMod tests of titan-missions/panel-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-panel");
	Tests_Run("TeamPanel_Size", Test_Size);
	Tests_Run("TeamPanel_Layout text", Test_Text);
	Tests_Run("TeamPanel_Layout empty parts", Test_Empty);
	Tests_Run("TeamPanel_Layout fits a page", Test_Fits);
	Tests_End();
}

void Test_Size()
{
	AssertEq("plain", TeamPanel_Size("abc"), 3);
	AssertEq("one digit counts as two", TeamPanel_Size("a 9"), 4);
	AssertEq("two digits", TeamPanel_Size("a 10"), 4);
	AssertEq("a full-width percent sign", TeamPanel_Size("10%"), 5);
}

void Test_Text()
{
	char out[512];
	TeamPanel_Layout(out, sizeof(out), "0:15 left", "500 XP + item chance", true,
		"Be the first to answer the quiz\nquestion right", "Goal: be first (2 players)", "Pick your answer in the menu");
	AssertStrEq("both teams", out, "Team Contracts\n0:15 left\nReward: 500 XP + item chance\n \nBoth teams\nBe the first to answer the quiz\nquestion right\n \nGoal: be first (2 players)\n \nPick your answer in the menu\n \n");
	TeamPanel_Layout(out, sizeof(out), "1:00 left", "1,000 XP + item chance", false,
		"Destroy 4 enemy Heavies", "Goal 4 (6 players)", "2/4 Heavies destroyed");
	AssertStrEq("one team", out, "Team Contracts\n1:00 left\nReward: 1,000 XP + item chance\n \nDestroy 4 enemy Heavies\n \nGoal 4 (6 players)\n \n2/4 Heavies destroyed\n \n");
}

void Test_Empty()
{
	char out[512];
	TeamPanel_Layout(out, sizeof(out), "1:00 left", "500 XP + item chance", false, "Objective", "", "Progress");
	AssertEq("no goal, no double gap", StrContains(out, "\n \n \n"), -1);
	Assert_Ends("no goal", out, "Objective\n \nProgress\n \n");
	TeamPanel_Layout(out, sizeof(out), "1:00 left", "500 XP + item chance", false, "Objective", "Goal", "");
	Assert_Ends("no progress", out, "Objective\n \nGoal\n \n");
}

void Assert_Ends(const char[] name, const char[] text, const char[] end)
{
	int from = strlen(text) - strlen(end);
	AssertEq(name, from >= 0 && strcmp(text[from], end) == 0, true);
}

void Test_Fits()
{
	// The longest shipped texts: a race for the supplies with a 31 byte name.
	char out[512];
	TeamPanel_Layout(out, sizeof(out), "12:34 left", "500 XP + item chance", true,
		"Carry the supplies to the drop\nzone first, every player sees the\ncarrier", "Goal 100% (24 players)",
		"RED 45% / BLU 30%.\nabcdefghijklmnopqrstuvwxyz12345\ncarries them");
	AssertEq("supplies fit", TeamPanel_Size(out) <= TEAM_PANEL_ROOM, true);
	AssertEq("the progress stays whole", StrContains(out, "carries them\n \n") != -1, true);
	AssertEq("the gap over the goal stays", StrContains(out, "carrier\n \nGoal 100% (24 players)\n \n") != -1, true);

	// Far too long: words go, the gaps stay.
	TeamPanel_Layout(out, sizeof(out), "12:34 left", "3,500 XP + item", false,
		"abcdefghijklmnopqrstuvwxyz abcdef\nabcdefghijklmnopqrstuvwxyz abcdef\nabcdefghijklmnopqrstuvwxyz abcdef\nabcdefghijklmnopqrstuvwxyz abcdef\nabcdefghijklmnopqrstuvwxyz abcdef",
		"Playing to 1,000 (24 players)", "RED 100 / BLU 200");
	AssertEq("long one fits", TeamPanel_Size(out) <= TEAM_PANEL_ROOM, true);
	Assert_Ends("goal and progress stay", out, "...\n \nPlaying to 1,000\n \nRED 100 / BLU 200\n \n");
}
