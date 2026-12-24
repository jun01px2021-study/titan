// titan-chat: text faces (#128). A shortcut such as ":shrug:" in a chat line is
// drawn as its text face, in any case, up to FACES_MAX in one line. The website
// keeps the line as it was typed. The list for players is in the docs
// (apps/fumadocs/content/docs/formatting.mdx) and the help article
// "website-formatting"; scripts/game/chat-faces.test.ts keeps the three equal.

#define FACES_MAX 5

static const char s_Faces[][][] =
{
	{ ":shrug:", "¯\\_(ツ)_/¯" },
	{ ":lenny:", "( ͡° ͜ʖ ͡°)" },
	{ ":thinking:", "( ͠° ͟ʖ ͡°)" },
	{ ":tableflip:", "(╯°□°)╯︵ ┻━┻" },
	{ ":unflip:", "┬─┬ ノ( ゜-゜ノ)" },
	{ ":disapprove:", "ಠ_ಠ" },
	{ ":bear:", "ʕ•ᴥ•ʔ" },
	{ ":cool:", "(⌐■_■)" },
	{ ":cry:", "(╥﹏╥)" },
	{ ":fight:", "(ง •̀_•́)ง" }
};

/** Draw the shortcuts of `message` as text faces. */
void Faces_Apply(char[] message, int maxlen)
{
	int left = FACES_MAX;
	for (int i = 0; i < sizeof(s_Faces) && left > 0; i++)
	{
		// The faces hold no shortcut, so each pass finds the next typed one.
		while (left > 0 && ReplaceStringEx(message, maxlen, s_Faces[i][0], s_Faces[i][1], -1, -1, false) != -1)
		{
			left--;
		}
	}
}
