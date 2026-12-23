// Tests of the aim text (titan-hud/target-pure.sp, #1615), run by test-titan-hud.sp.

static int LinesOf(const char[] text)
{
	int lines = 1;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if (text[i] == '\n')
		{
			lines++;
		}
	}
	return lines;
}

void Test_TargetLines()
{
	char out[TARGET_TEXT_LEN];
	Target_Lines(false, "5", "", "", "", "", out, sizeof(out));
	AssertStrEq("only the level", out, "Level 5");
	Target_Lines(true, "R2 · 44", "", "Hello", "", "", out, sizeof(out));
	AssertStrEq("the first line is left for the Hud Title", out, " \nLevel R2 · 44\nHello");
	Target_Lines(true, "5", "Lives in Spawn", "I got replaced by AI", "Titanium Summer Wars 2017 Coin", "", out, sizeof(out));
	AssertStrEq("a full block, no empty line", out,
		" \nLevel 5\nLives in Spawn\nI got replaced by AI\nBadge: Titanium Summer\nWars 2017 Coin");
	Target_Lines(false, "5", "", "", "Vintage Coin", "AFK for 2 mins", out, sizeof(out));
	AssertStrEq("no gap without a status", out, "Level 5\nBadge: Vintage Coin\nAFK for 2 mins");
	Target_Lines(true, "5", "Lives in Spawn", "one two three four five six seven eight nine ten eleven twelve thirteen",
		"Titanium Summer Wars 2017 Coin", "AFK for 2 mins", out, sizeof(out));
	AssertEq("never more than the limit", LinesOf(out), TARGET_LINES);
	AssertTrue("the AFK line stays", StrContains(out, "\nAFK for 2 mins") != -1);
	AssertTrue("the badge stays", StrContains(out, "\nBadge: ") != -1);
}
