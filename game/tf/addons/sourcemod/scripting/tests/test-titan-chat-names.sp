// Tests of the clean-up of a player's own text for chat (#1537,
// include/titan/common/nametext.inc): line breaks, control characters and
// block filler go, letters, symbols and emoji stay. A styled name that is too
// long loses colours first, never half a colour code or letter (#1644). A plugin's
// line with the longest names keeps every word (#2016, titan/common/chatsplit.inc).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
// The chat includes know titan-api, which this server does not run.
#undef REQUIRE_PLUGIN
#include <titan/common/nametext>
#include <titan/common/chatsplit>
#define REQUIRE_PLUGIN

#include "harness.sp"

/** TITAN_CHAT_LINE_BYTES (titan/common/chat.inc): the longest chat line, with the closing NUL. */
#define LINE_BYTES 253
/** Letters of the longest name a player can have. */
#define LONG_LETTERS 32

public Plugin myinfo =
{
	name = "Titan tests: names in chat",
	author = "Titan",
	description = "SourceMod tests of include/titan/common/nametext.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-names");
	Tests_Run("Titan_CleanNameText drops filler", Test_Dropped);
	Tests_Run("Titan_CleanNameText keeps names", Test_Kept);
	Tests_Run("Titan_FitStyled keeps text that fits", Test_FitKept);
	Tests_Run("Titan_FitStyled drops colours first", Test_FitColours);
	Tests_Run("a reward line keeps its reward", Test_FitReward);
	Tests_Run("a net worth line is whole (#2016)", Test_NetWorthLine);
	Tests_Run("every line with styled names keeps its words", Test_NamedLines);
	Tests_Run("a line of any length keeps its words", Test_AnyLength);
	Tests_Run("the line's own colours stay", Test_LineColours);
	Tests_End();
}

void Check(const char[] label, const char[] name, const char[] want)
{
	char text[128];
	strcopy(text, sizeof(text), name);
	Titan_CleanNameText(text);
	AssertStrEq(label, text, want);
}

void Test_Dropped()
{
	Check("typed line breaks and blocks", "\\n\\n\\n\\n\\n[1000] ██▓▒░ Medic", "[1000]  Medic");
	Check("real line breaks", "\n\r\nMedic\n", "Medic");
	Check("colour bytes", "\x03Medic\x01", "Medic");
	Check("a text direction switch", "Med\xE2\x80\xAEic", "Medic");
	Check("empty letters", "\xE3\x85\xA4Medic\xE2\xA0\x80", "Medic");
	Check("only filler", "\\n██\n", "");
}

void Test_Kept()
{
	static const char names[][] = {
		"Poot Man",
		"¯\\_(ツ)_/¯",
		"Søren Ünal",
		"Иван",
		"王小明",
		"علي",
		"한국",
		"★ Star ♥ ■",
		"👩‍🚀 Pilot",
		"a\\b"
	};
	for (int i = 0; i < sizeof(names); i++)
	{
		Check(names[i], names[i], names[i]);
	}
}

/** 32 emoji, each with a colour of its own: the longest name with the most colours. */
void LongName(char[] out, int maxlen)
{
	out[0] = '\0';
	for (int i = 0; i < LONG_LETTERS; i++)
	{
		Format(out, maxlen, "%s\x07FF80%02X😀", out, i * 8);
	}
}

/** The emoji of LongName in `text`, or -1 when a colour code or a letter is cut. */
int CountEmoji(const char[] text)
{
	int found = 0;
	int len = strlen(text);
	int i = 0;
	while (i < len)
	{
		int code = Titan_ColorCodeBytes(text, i);
		if (code > 0)
		{
			for (int d = 1; d < code; d++)
			{
				if (i + d >= len || !IsCharHex(text[i + d]))
				{
					return -1;
				}
			}
			i += code;
			continue;
		}
		if (strncmp(text[i], "😀", 4) != 0)
		{
			return -1;
		}
		found++;
		i += 4;
	}
	return found;
}

bool IsCharHex(int c)
{
	return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'F');
}

void Test_FitKept()
{
	char text[64] = "\x07FF4040Medic\x07FFFFFF";
	char want[64];
	strcopy(want, sizeof(want), text);
	AssertEq("length", Titan_FitStyled(text, sizeof(text)), strlen(want));
	AssertStrEq("text", text, want);
}

void Test_FitColours()
{
	char name[512], text[512], label[32];
	LongName(name, sizeof(name));
	static const int sizes[] = { 400, 200, 144, 136, 100, 64, 21, 12, 8, 4, 1 };
	for (int i = 0; i < sizeof(sizes); i++)
	{
		strcopy(text, sizeof(text), name);
		int len = Titan_FitStyled(text, sizes[i]);
		FormatEx(label, sizeof(label), "%d bytes: length", sizes[i]);
		AssertEq(label, len, strlen(text));
		FormatEx(label, sizeof(label), "%d bytes: fits", sizes[i]);
		AssertTrue(label, len < sizes[i]);
		// All 32 letters stay while they fit with one colour (128 + 7 + the NUL).
		int letters = CountEmoji(text);
		FormatEx(label, sizeof(label), "%d bytes: letters", sizes[i]);
		if (sizes[i] >= LONG_LETTERS * 4 + 8)
		{
			AssertEq(label, letters, LONG_LETTERS);
		}
		else
		{
			AssertTrue(label, letters >= 0);
		}
	}
}

/** The line of Objective_PrintRewardAll (include/titan/challenges.inc). */
void Test_FitReward()
{
	char name[512], line[1024];
	LongName(name, sizeof(name));
	char reward[] = "\x07FFFFFFhas earned from 3 campaign contracts: \x07FFD70045,000 XP";
	Titan_FitStyled(name, LINE_BYTES - 2 - strlen(reward));
	int letters = CountEmoji(name);
	AssertEq("every letter of the name", letters, LONG_LETTERS);
	int len = FormatEx(line, sizeof(line), "\x01%s %s", name, reward);
	AssertTrue("the line fits", len < LINE_BYTES);
	AssertStrEq("the reward is whole", line[len - strlen(reward)], reward);
}

/**
 * The most a styled name can be (TitanChat_StyledName): a title, a tag, the
 * longest name with a colour per letter and the closing white, in
 * TITAN_CHAT_NAME_BYTES as titan-chat hands it out.
 */
void StyledName(char[] out, int maxlen)
{
	char name[512];
	strcopy(name, sizeof(name), "\x07FFD700Grandmaster of the Payload \x074BDEFF[Titan+] ");
	for (int i = 0; i < 31; i++)
	{
		Format(name, sizeof(name), "%s\x07%02X80FF%c", name, i * 8, 'A' + i % 26);
	}
	StrCat(name, sizeof(name), "\x07FFFFFF");
	Titan_FitStyled(name, maxlen < 200 ? maxlen : 200);
	strcopy(out, maxlen, name);
}

/** `line` without its colour codes. */
void Visible(const char[] line, char[] out, int maxlen)
{
	int w = 0;
	int i = 0;
	while (line[i] != '\0' && w < maxlen - 1)
	{
		int code = Titan_ChatCodeBytes(line, i);
		if (code == 0)
		{
			out[w++] = line[i++];
			continue;
		}
		i += code;
	}
	out[w] = '\0';
}

/** Sends `line` as Titan_PrintLine does: every part fits and all of its text arrives. Returns the parts. */
int CheckLine(const char[] label, const char[] line)
{
	char fitted[TITAN_CHAT_FULL_BYTES], part[TITAN_CHAT_PRINT_BYTES], what[96];
	strcopy(fitted, sizeof(fitted), line);
	Titan_FitChatLine(fitted, sizeof(part));
	int pos = 0;
	bool fits = true;
	for (int n = 0; n < TITAN_CHAT_MAX_PARTS && fitted[pos] != '\0'; n++)
	{
		int len = Titan_NextChatPart(fitted, pos, part, sizeof(part));
		fits = fits && len == strlen(part) && len < TITAN_CHAT_PRINT_BYTES;
	}
	FormatEx(what, sizeof(what), "%s: every part fits", label);
	AssertTrue(what, fits);
	FormatEx(what, sizeof(what), "%s: nothing is left over", label);
	AssertEq(what, pos, strlen(fitted));

	char want[TITAN_CHAT_FULL_BYTES], got[TITAN_CHAT_FULL_BYTES];
	int parts = Titan_ChatLineText(line, got, sizeof(got));
	ReplaceString(got, sizeof(got), " / ", " ");
	Visible(line, want, sizeof(want));
	FormatEx(what, sizeof(what), "%s: the words", label);
	AssertStrEq(what, got, want);
	return parts;
}

void Test_NetWorthLine()
{
	char name[200], line[TITAN_CHAT_FULL_BYTES], text[TITAN_CHAT_FULL_BYTES];
	StyledName(name, sizeof(name));
	FormatEx(line, sizeof(line), "%s(Currency) %s\x07FFFFFF's net worth is around \x074BDEFF$%s\x07FFFFFF.",
		TITAN_CHAT_TAG, name, "3,001,002,348");
	AssertTrue("the line is too long with every colour", strlen(line) >= TITAN_CHAT_PRINT_BYTES);
	AssertEq("one chat line", CheckLine("net worth", line), 1);
	Titan_ChatLineText(line, text, sizeof(text));
	LogMessage("Net worth line, %d bytes with colours: %s", strlen(line), text);
	AssertTrue("the amount is whole", StrContains(text, "'s net worth is around $3,001,002,348.") != -1);
}

/** The shapes of the lines that take a styled name, the longest ones of the plugins. */
void Test_NamedLines()
{
	static const char formats[][] = {
		"\x01%s\x01 is joining.",
		"\x01%s has unlocked: \x07FFD700Professional Killstreak Australium Rocket Launcher Fabricator",
		"\x01(Progression) %s \x07FFFFFFis ranked \x074BDEFF12,345/678,901 \x07FFFFFFwith a total of \x074BDEFF1,234,567,890 \x07FFFFFFXP.",
		"\x01%s fired a \x07FF8000Giftapult\x01: a \x07FFD700Unusual Team Captain\x01 flew to a player who just left!",
		"\x01%s \x07FFFFFFis selling: 45 keys and a Burning Flames Team Captain. Wants: offers in pure. \x074BDEFFtitan.tf/market/posts/123456",
		"\x01%s\x01 beat %s\x01 in a showdown and takes \x0764E76545,000 credits\x01, a new record on this server!"
	};
	char name[200], line[TITAN_CHAT_FULL_BYTES], label[32];
	StyledName(name, sizeof(name));
	for (int i = 0; i < sizeof(formats); i++)
	{
		strcopy(line, sizeof(line), formats[i]);
		ReplaceString(line, sizeof(line), "%s", name);
		FormatEx(label, sizeof(label), "line %d", i + 1);
		int parts = CheckLine(label, line);
		FormatEx(label, sizeof(label), "line %d: at most two chat lines", i + 1);
		AssertTrue(label, parts >= 1 && parts <= 2);
	}
}

/** One long name, then two, with more and more words after them. */
void Test_AnyLength()
{
	char name[200], line[TITAN_CHAT_FULL_BYTES], label[32];
	StyledName(name, sizeof(name));
	for (int names = 1; names <= 2; names++)
	{
		FormatEx(line, sizeof(line), "\x01%s\x01", name);
		if (names == 2)
		{
			Format(line, sizeof(line), "%s and %s\x01", line, name);
		}
		for (int words = 0; words < 30; words++)
		{
			Format(line, sizeof(line), "%s word%d", line, words);
			FormatEx(label, sizeof(label), "%d names, %d words", names, words + 1);
			CheckLine(label, line);
		}
	}
}

void Test_LineColours()
{
	// A line that fits stays as it is.
	char line[TITAN_CHAT_FULL_BYTES] = "\x01\x07FF0000A\x0700FF00B\x07FFFFFF got \x0764E7655\x07FFFFFF keys";
	char want[TITAN_CHAT_FULL_BYTES];
	strcopy(want, sizeof(want), line);
	AssertEq("length", Titan_FitChatLine(line, TITAN_CHAT_PRINT_BYTES), strlen(want));
	AssertStrEq("a short line", line, want);
	// One that does not loses the steps of the name, and no other colour.
	Titan_FitChatLine(line, 1);
	AssertStrEq("no room at all", line, "\x01\x07FF0000AB\x07FFFFFF got \x0764E7655\x07FFFFFF keys");
	// A code that colours nothing goes first.
	strcopy(line, sizeof(line), "\x01\x07FFFFFF\x07FF0000A\x0700FF00B");
	Titan_FitChatLine(line, strlen(line));
	AssertStrEq("an unseen colour", line, "\x01\x07FF0000A\x0700FF00B");
}
