// Tests of the rainbow chat colours (titan-chat/rainbow-pure.sp, #168): one
// colour per letter when it fits, wider steps when it does not, never a lost or
// broken letter, never more chat lines, colours already in the text kept, and no
// mark left in the line. apps/server/src/services/chat/rainbow.test.ts checks
// the same lines in TypeScript.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
// The chat includes know titan-api, which this server does not run.
#undef REQUIRE_PLUGIN
#include <titan/common/string>
#include <titan/common/chatsplit>
#include <titan/common/shimmer>
#define REQUIRE_PLUGIN

#include "harness.sp"
#include "../titan-chat/rainbow-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-chat rainbow",
	author = "Titan",
	description = "SourceMod tests of titan-chat/rainbow-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-rainbow");
	Tests_Run("Rainbow_StripMarks", Test_StripMarks);
	Tests_Run("Rainbow_Color", Test_Color);
	Tests_Run("Rainbow_Paint per letter", Test_PerLetter);
	Tests_Run("Rainbow_Paint plain lines", Test_Plain);
	Tests_Run("Rainbow_Paint colours in the text", Test_KeepColors);
	Tests_Run("Rainbow_Paint whole letters", Test_WholeLetters);
	Tests_Run("Rainbow_Paint long lines", Test_LongLines);
	Tests_End();
}

/** `line` without colour codes: what a player reads. */
void ReadText(const char[] line, char[] out, int maxlen)
{
	int w = 0;
	int i = 0;
	while (line[i] != '\0' && w < maxlen - 1)
	{
		int code = Titan_ChatCodeBytes(line, i);
		if (code > 0)
		{
			i += code;
			continue;
		}
		out[w++] = line[i++];
	}
	out[w] = '\0';
}

int CountCodes(const char[] line)
{
	int count = 0;
	int i = 0;
	while (line[i] != '\0')
	{
		int code = Titan_ChatCodeBytes(line, i);
		count += code == 7 ? 1 : 0;
		i += code > 0 ? code : 1;
	}
	return count;
}

void Test_StripMarks()
{
	char text[32];
	strcopy(text, sizeof(text), "\x0Ea\x0Fb\x0E\x0F c");
	Rainbow_StripMarks(text);
	AssertStrEq("marks a player typed", text, "ab c");
}

void Test_Color()
{
	char code[16];
	Rainbow_Color(0, 7, code, sizeof(code));
	AssertStrEq("first", code, "\x07FF6B6B");
	Rainbow_Color(3, 7, code, sizeof(code));
	AssertStrEq("middle", code, "\x0769DB7C");
	Rainbow_Color(6, 7, code, sizeof(code));
	AssertStrEq("last", code, "\x07C58BFF");
	Rainbow_Color(0, 1, code, sizeof(code));
	AssertStrEq("one letter", code, "\x07FF6B6B");
}

void Test_PerLetter()
{
	char line[512];
	strcopy(line, sizeof(line), "\x01\x0E\x07FFFFFFab c\x0F");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("a space takes no colour", line, "\x01\x07FF6B6Ba\x0769DB7Cb \x07C58BFFc");

	strcopy(line, sizeof(line), "\x01\x0E\x07B8383BAl\x0F\x07FFFFFF : hi");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("only the name", line, "\x01\x07FF6B6BA\x07C58BFFl\x07FFFFFF : hi");

	strcopy(line, sizeof(line), "\x0E\x07B8383BAl\x0F : hi");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("the plain colour comes back after it", line, "\x07FF6B6BA\x07C58BFFl \x07B8383B: hi");
}

void Test_Plain()
{
	char line[512];
	strcopy(line, sizeof(line), "\x01\x07B8383BAl\x07FFFFFF : hi");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("no mark", line, "\x01\x07B8383BAl\x07FFFFFF : hi");

	strcopy(line, sizeof(line), "\x01\x0E\x07FFFFFF  \x0F");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("only spaces", line, "\x01\x07FFFFFF  ");
}

void Test_KeepColors()
{
	char line[512];
	strcopy(line, sizeof(line), "\x0E\x07FFFFFFa \x07B8383B@Bo\x07FFFFFF b\x0F");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("a mentioned name", line, "\x07FF6B6Ba \x07B8383B@Bo \x07C58BFFb");
}

void Test_WholeLetters()
{
	char line[512];
	strcopy(line, sizeof(line), "\x0E\x07FFFFFFé\xC2\xA0e\xCC\x81👍🏽\x0F");
	Rainbow_Paint(line, sizeof(line));
	AssertStrEq("accents and emoji", line, "\x07FF6B6Bé\xC2\xA0\x0769DB7Ce\xCC\x81\x07C58BFF👍🏽");
}

/** A line of `letters` letters in words of 7 after a rainbow name, painted and checked. */
void CheckLong(int letters, int before)
{
	char line[512], plain[512], drawn[512], read[512], what[64];
	strcopy(line, sizeof(line), "\x01\x0E\x07B8383BSome Long Name\x0F\x07FFFFFF : \x0E\x07FFFFFF");
	int w = strlen(line);
	for (int i = 0; i < letters; i++)
	{
		if (i % 8 == 7)
		{
			line[w++] = ' ';
			continue;
		}
		line[w++] = 0xC3;
		line[w++] = 0xA9;
	}
	line[w++] = RAINBOW_CLOSE;
	line[w] = '\0';
	strcopy(plain, sizeof(plain), line);
	Rainbow_StripMarks(plain);
	strcopy(drawn, sizeof(drawn), line);
	Rainbow_Paint(drawn, sizeof(drawn), before);
	int parts = Rainbow_Parts(plain, before);
	int room = parts * (TITAN_CHAT_LINE_BYTES - 1) - before - strlen(plain);
	FormatEx(what, sizeof(what), "%d letters after %d bytes: ", letters, before);
	AssertTrue(what, Rainbow_Parts(drawn, before) <= parts);
	AssertTrue(what, StrContains(drawn, RAINBOW_OPEN_TEXT) == -1 && StrContains(drawn, RAINBOW_CLOSE_TEXT) == -1);
	ReadText(plain, read, sizeof(read));
	strcopy(plain, sizeof(plain), read);
	ReadText(drawn, read, sizeof(read));
	AssertStrEq(what, read, plain);
	// Without rainbow it has 3 codes; two colours for each part need 14 bytes more.
	AssertTrue(what, room < 28 || CountCodes(drawn) >= 5);
}

void Test_LongLines()
{
	for (int letters = 4; letters <= 100; letters += 8)
	{
		CheckLong(letters, 0);
		CheckLong(letters, 40);
	}
	// 52 letters in one word: more codes than one message can carry.
	char line[512];
	strcopy(line, sizeof(line), "\x01\x0E\x07FFFFFFabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz\x0F");
	Rainbow_Paint(line, sizeof(line));
	AssertEq("one message", Rainbow_Parts(line, 0), 1);
	AssertTrue("wider steps", CountCodes(line) < 52 && CountCodes(line) >= 26);
}
