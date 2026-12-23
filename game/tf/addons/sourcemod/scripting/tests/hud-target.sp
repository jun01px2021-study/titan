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
	Target_Lines("5", "", "", "", "", out, sizeof(out));
	AssertStrEq("only the level", out, "Level 5");
	Target_Lines("R2 · 44", "", "Hello", "", "", out, sizeof(out));
	AssertStrEq("level and status", out, "Level R2 · 44\nHello");
	Target_Lines("5", "Lives in Spawn", "I got replaced by AI", "Titanium Summer Wars 2017 Coin", "", out, sizeof(out));
	AssertStrEq("a full block, an empty line before the badge, a long badge without its label", out,
		"Level 5 Lives in Spawn\nI got replaced by AI\n \nTitanium Summer Wars 2017 Coin");
	Target_Lines("5", "", "", "Vintage Coin", "AFK for 2 mins", out, sizeof(out));
	AssertStrEq("one empty line without a status", out, "Level 5\n \nBadge: Vintage Coin\nAFK for 2 mins");
	Target_Lines("5", "", "Hello", "Vintage Coin", "AFK for 2 mins", out, sizeof(out));
	AssertStrEq("AFK takes the badge's line", out, "Level 5\nHello\n \nAFK for 2 mins");
	Target_Lines("R29 · 446", "The one who lives in the enemy spawn", "Hello", "Vintage Coin", "", out, sizeof(out));
	AssertStrEq("a long worn title has its own line", out, "Level R29 · 446\nThe one who lives in the enemy spawn\nHello");
	Target_Lines("5", "", "one two three four five six seven eight nine ten eleven twelve thirteen", "", "", out, sizeof(out));
	AssertEq("a long status takes two lines", LinesOf(out), TARGET_LINES);
	Target_Lines("5", "Lives in Spawn", "one two three four five six seven eight nine ten eleven twelve thirteen",
		"Titanium Summer Wars 2017 Coin", "AFK for 2 mins", out, sizeof(out));
	AssertEq("never more than the limit and the empty line", LinesOf(out), TARGET_LINES + 1);
	AssertTrue("the AFK line stays", StrContains(out, "\n \nAFK for 2 mins") != -1);
}
