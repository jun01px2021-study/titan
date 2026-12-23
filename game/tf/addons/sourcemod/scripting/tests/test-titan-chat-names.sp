// Tests of the clean-up of a player's own text for chat (#1537,
// include/titan/common/nametext.inc): line breaks, control characters and
// block filler go, letters, symbols and emoji stay. A styled name that is too
// long loses colours first, never half a colour code or letter (#1644).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/nametext>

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
