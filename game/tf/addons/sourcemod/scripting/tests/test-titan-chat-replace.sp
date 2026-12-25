// Tests of the chat replacements (titan-chat/replace-pure.sp, #177): whole words,
// capitals in several scripts, kept @names, rules in order and a line that never
// grows past its size or ends in half a letter. chat-replace.test.ts in
// packages/contracts/src checks the same lines in TypeScript.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-chat/replace-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-chat replace",
	author = "Titan",
	description = "SourceMod tests of titan-chat/replace-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

char g_sLine[REPLACE_LINE_SIZE];
char g_sKept[REPLACE_LINE_SIZE];

public void OnPluginStart()
{
	Tests_Begin("titan-chat-replace");
	Tests_Run("Replace_Mode", Test_Mode);
	Tests_Run("Replace_Fold", Test_Fold);
	Tests_Run("Replace_Rule contains", Test_Contains);
	Tests_Run("Replace_Rule word", Test_Word);
	Tests_Run("Replace_Rule exact", Test_Exact);
	Tests_Run("Replace_Rule kept names", Test_Kept);
	Tests_Run("Replace_Rule long lines", Test_LongLines);
	Tests_End();
}

/** A new line; `name` in it is kept text ("" for none). */
void Start(const char[] text, const char[] name = "")
{
	strcopy(g_sLine, sizeof(g_sLine), text);
	for (int i = 0; i < sizeof(g_sKept); i++)
	{
		g_sKept[i] = 0;
	}
	int at = name[0] == '\0' ? -1 : StrContains(text, name);
	for (int i = 0; at != -1 && name[i] != '\0'; i++)
	{
		g_sKept[at + i] = 1;
	}
}

bool Run(int mode, const char[] pattern, const char[] replacement)
{
	char folded[REPLACE_PATTERN_SIZE];
	Replace_Fold(pattern, folded, sizeof(folded));
	return Replace_Rule(g_sLine, g_sKept, mode, folded, replacement);
}

void Test_Mode()
{
	AssertEq("contains", Replace_Mode("contains"), REPLACE_CONTAINS);
	AssertEq("word", Replace_Mode("word"), REPLACE_WORD);
	AssertEq("exact", Replace_Mode("exact"), REPLACE_EXACT);
	AssertEq("unknown", Replace_Mode("regex"), -1);
}

void Test_Fold()
{
	char out[64];
	Replace_Fold("ABC xyz 1!", out, sizeof(out));
	AssertStrEq("ascii", out, "abc xyz 1!");
	Replace_Fold("ÉÜÑ × ß", out, sizeof(out));
	AssertStrEq("accents", out, "éüñ × ß");
	Replace_Fold("ĄĆĘŁŃÓŚŹŻ ąćęłńóśźż", out, sizeof(out));
	AssertStrEq("polish", out, "ąćęłńóśźż ąćęłńóśźż");
	Replace_Fold("ЖПРЯЁ", out, sizeof(out));
	AssertStrEq("cyrillic", out, "жпряё");
	Replace_Fold("ΑΣΩ", out, sizeof(out));
	AssertStrEq("greek", out, "ασω");
	Replace_Fold("日本 😀 A", out, sizeof(out));
	AssertStrEq("no capitals", out, "日本 😀 a");
}

void Test_Contains()
{
	Start("Noob noob NOOBS");
	AssertTrue("changed", Run(REPLACE_CONTAINS, "noob", "friend"));
	AssertStrEq("every place", g_sLine, "friend friend friendS");
	AssertFalse("nothing left", Run(REPLACE_CONTAINS, "noob", "friend"));

	Start("aa");
	Run(REPLACE_CONTAINS, "a", "aa");
	AssertStrEq("not read again", g_sLine, "aaaa");

	Start("ДУРАК");
	Run(REPLACE_CONTAINS, "дурак", "друг");
	AssertStrEq("cyrillic", g_sLine, "друг");
}

void Test_Word()
{
	Start("class pass ass");
	Run(REPLACE_WORD, "ass", "***");
	AssertStrEq("longer words stay", g_sLine, "class pass ***");
	Start("ASS, ass!");
	Run(REPLACE_WORD, "Ass", "***");
	AssertStrEq("signs end a word", g_sLine, "***, ***!");
	Start("assassin éass ass_");
	AssertFalse("letters around it", Run(REPLACE_WORD, "ass", "***"));
	Start("😀ass😀");
	Run(REPLACE_WORD, "ass", "***");
	AssertStrEq("an emoji ends a word", g_sLine, "😀***😀");
	Start("cat");
	Run(REPLACE_WORD, "cat", "dog");
	Run(REPLACE_WORD, "dog", "bird");
	AssertStrEq("rules in order", g_sLine, "bird");
}

void Test_Exact()
{
	Start("  gg EZ ");
	Run(REPLACE_EXACT, "GG ez", "good game everyone");
	AssertStrEq("whole message", g_sLine, "good game everyone");
	Start("gg ez lol");
	AssertFalse("more than it", Run(REPLACE_EXACT, "gg ez", "good game everyone"));
	Start("gg");
	AssertFalse("less than it", Run(REPLACE_EXACT, "gg ez", "good game everyone"));
}

void Test_Kept()
{
	Start("noob @noob is a noob", "@noob");
	Run(REPLACE_WORD, "noob", "friend");
	AssertStrEq("a name stays", g_sLine, "friend @noob is a friend");
	AssertEq("it moved", g_sKept[7], 1);
	AssertEq("free before it", g_sKept[6], 0);
	AssertEq("free after it", g_sKept[12], 0);
	AssertFalse("still kept", Run(REPLACE_WORD, "noob", "friend"));

	Start("@bobass ass", "@bob");
	Run(REPLACE_WORD, "ass", "***");
	AssertStrEq("letters beside a name", g_sLine, "@bobass ***");
}

void Test_LongLines()
{
	char text[REPLACE_LINE_SIZE], grow[REPLACE_TEXT_SIZE];
	for (int i = 0; i < 20; i++)
	{
		text[i] = 'a';
	}
	StrCat(text, sizeof(text), "@bob");
	for (int i = 0; i < sizeof(grow) - 1; i++)
	{
		grow[i] = 'a';
	}
	Start(text, "@bob");
	Run(REPLACE_CONTAINS, "a", grow);
	AssertEq("full", strlen(g_sLine), REPLACE_LINE_SIZE - 1);
	AssertEq("no half name", FindCharInString(g_sLine, '@'), -1);

	// 254 bytes and then a two-byte letter: it does not fit, so none of it stays.
	char wide[REPLACE_TEXT_SIZE];
	for (int i = 0; i < 126; i++)
	{
		wide[i] = 'b';
	}
	StrCat(wide, sizeof(wide), "é");
	Start("xx");
	Run(REPLACE_CONTAINS, "x", wide);
	AssertEq("no half letter", strlen(g_sLine), REPLACE_LINE_SIZE - 2);
}
