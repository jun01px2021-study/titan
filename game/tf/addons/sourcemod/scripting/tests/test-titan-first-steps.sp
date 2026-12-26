// Tests of the side panel block of a new player's First steps
// (titan-challenges/first_steps-pure.sp), #2089.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/wrap>

#include "harness.sp"
#include "../titan-challenges/first_steps-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: first steps",
	author = "Titan",
	description = "SourceMod tests of the First steps block on the side panel",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-first-steps");
	Tests_Run("First_Build", Test_Build);
	Tests_Run("First_Build fits one page", Test_Fits);
	Tests_Run("First_Words", Test_Words);
	Tests_End();
}

void Test_Build()
{
	char text[FIRST_BLOCK_BYTES];
	First_Build(text, sizeof(text), "First steps", 1, 4, "Play 3 minutes.", "1/3", "", "1,000 XP, 25 Gems");
	AssertStrEq("a step with a count", text, "First steps 1 of 4\n  \nPlay 3 minutes. 1/3\n  \nPays 1,000 XP, 25 Gems\n \n");
	First_Build(text, sizeof(text), "First steps", 4, 4, "Come back tomorrow.", "", "9h 58m", "Epic Chest");
	AssertStrEq("a step that opens later", text, "First steps 4 of 4\n  \nCome back tomorrow.\nOpens in 9h 58m\n  \nPays Epic Chest\n \n");
	First_Build(text, sizeof(text), "First steps", 3, 4, "Type !inv", "", "", "");
	AssertStrEq("nothing to pay, no empty part", text, "First steps 3 of 4\n  \nType !inv\n \n");
}

/** The longest words that may be shown still leave the reward and the end of the block. */
void Test_Fits()
{
	char task[FIRST_TASK_BYTES + 1], pays[FIRST_PAYS_BYTES + 1], text[FIRST_BLOCK_BYTES];
	for (int i = 0; i < FIRST_TASK_BYTES; i++)
	{
		task[i] = i % 8 == 7 ? ' ' : 'a';
	}
	for (int i = 0; i < FIRST_PAYS_BYTES; i++)
	{
		pays[i] = i % 8 == 7 ? ' ' : 'b';
	}
	First_Build(text, sizeof(text), "First steps of Titan", 4, 4, task, "", "23h 59m", pays);
	int length = strlen(text);
	AssertTrue("under the page limit", length < FIRST_BLOCK_BYTES - 1);
	AssertStrEq("ends the block", text[length - 3], "\n \n");
}

void Test_Words()
{
	char text[256];
	strcopy(text, sizeof(text), "Play 3 minutes.");
	First_Words(text, sizeof(text), FIRST_TASK_BYTES, "Join the fight");
	AssertStrEq("short enough", text, "Play 3 minutes.");
	First_Words(text, sizeof(text), 5, "Join the fight");
	AssertStrEq("too long: the name", text, "Join the fight");
	text[0] = '\0';
	First_Words(text, sizeof(text), FIRST_TASK_BYTES, "Join the fight");
	AssertStrEq("none: the name", text, "Join the fight");
}
