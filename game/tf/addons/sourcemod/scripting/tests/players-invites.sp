// The words of the guild invites in game (titan-players/invites_pure.sp,
// titantf/titan#718). Part of test-titan-players.sp.

#include "../titan-players/invites_pure.sp"

void Invites_RunTests()
{
	Tests_Run("Invites_TimeLeft", Test_InvitesTimeLeft);
	Tests_Run("Invites_HasLapsed", Test_InvitesLapsed);
	Tests_Run("Invites_EndText", Test_InvitesEndText);
}

static void Invites_AssertLeft(int seconds, const char[] expected)
{
	char left[24];
	Invites_TimeLeft(left, sizeof(left), seconds);
	AssertTrue(expected, StrEqual(left, expected));
}

void Test_InvitesTimeLeft()
{
	Invites_AssertLeft(14 * 86400, "14 days");
	Invites_AssertLeft(2 * 86400 - 1, "1 day");
	Invites_AssertLeft(86400 - 1, "23 hours");
	Invites_AssertLeft(3600, "1 hour");
	Invites_AssertLeft(3599, "less than an hour");
	Invites_AssertLeft(-5, "less than an hour");
}

void Test_InvitesLapsed()
{
	AssertFalse("a second left", Invites_HasLapsed(1001, 1000));
	AssertTrue("this second", Invites_HasLapsed(1000, 1000));
	AssertTrue("past", Invites_HasLapsed(999, 1000));
}

void Test_InvitesEndText()
{
	char label[INVITE_LABEL_LEN], text[192];
	Invites_Label(label, sizeof(label), "ABC", "100% Titans");
	AssertTrue("label", StrEqual(label, "[ABC] 100% Titans"));
	Invites_EndText(text, sizeof(text), label, true);
	AssertTrue("lapsed", StrEqual(text, "The guild invite from [ABC] 100% Titans has lapsed."));
	Invites_EndText(text, sizeof(text), label, false);
	AssertTrue("closed", StrEqual(text, "The guild invite from [ABC] 100% Titans was answered or withdrawn."));
}
