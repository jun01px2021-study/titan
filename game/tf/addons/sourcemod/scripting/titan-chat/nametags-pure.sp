// titan-chat: the name tag rules without game state (nametags.sp), so
// tests/test-titan-chat-nametags.sp can run them. Needs Titan_IsValidHex
// (<titan/common/string>) and Titan_GradientAt (<titan/common/shimmer>).

/**
 * Bytes for "front tag + name + back tag" in one chat line (contract
 * NAME_ROOM.gameChat), counted in the tags' words like on the site. SayText2
 * carries 252 bytes; the rest is left to the 127 byte message, "*DEAD*(TEAM)",
 * the colour codes and the chat prefix.
 */
#define NAME_TAG_ROOM 48

/**
 * Extra bytes the colour codes of the shown tags may take (#1139): the words
 * fit NAME_TAG_ROOM, the codes ride on top, up to 9 of them. Past that the
 * tags print in one colour. A message that still runs long continues on a
 * second line (include/titan/common/chatsplit.inc).
 */
#define NAME_TAG_CODE_ROOM 64

/**
 * Takes each "#RRGGBB" code out of a tag, in place: the words alone, as the
 * site counts them (#1139).
 */
stock void NameTags_StripCodes(char[] tag)
{
	int len = strlen(tag);
	int out = 0;
	char code[8];
	for (int i = 0; i < len; i++)
	{
		if (tag[i] == '#' && i + 6 < len)
		{
			strcopy(code, 7, tag[i + 1]);
			if (Titan_IsValidHex(code))
			{
				i += 6;
				continue;
			}
		}
		tag[out++] = tag[i];
	}
	tag[out] = '\0';
}

/**
 * Turns each "#RRGGBB" code of a tag into a chat colour switch, in place (the
 * same length), as the legacy chat did (FormatName: ReplaceString "#" with
 * "\x07"): "#5773f1Bl#6a74eea#7374ecck Knight" is a blue fade. Runs after
 * Chat_StripColorBytes, which would take the switches out again.
 */
stock void NameTags_ColorCodes(char[] tag)
{
	int len = strlen(tag);
	char code[8];
	for (int i = 0; i + 6 < len; i++)
	{
		if (tag[i] != '#')
		{
			continue;
		}
		strcopy(code, 7, tag[i + 1]);
		if (Titan_IsValidHex(code))
		{
			tag[i] = '\x07';
			i += 6;
		}
	}
}

/**
 * Which tags fit NAME_TAG_ROOM with a `nameSize` byte name, counted in the
 * tags' words (`frontSize`/`backSize`: bytes without colour codes, 0 when no
 * tag), as the site counts them (@hype/contracts/name-tags `fitName`, #1139).
 * Both when they fit; else the front tag alone; else the back tag alone; else
 * none. Each tag costs its length plus one space.
 */
stock void NameTags_FitSizes(int nameSize, int frontSize, int backSize, bool &front, bool &back)
{
	front = false;
	back = false;
	int frontCost = frontSize > 0 ? frontSize + 1 : -1;
	int backCost = backSize > 0 ? backSize + 1 : -1;
	if (frontCost > 0 && backCost > 0 && nameSize + frontCost + backCost <= NAME_TAG_ROOM)
	{
		front = true;
		back = true;
	}
	else if (frontCost > 0 && nameSize + frontCost <= NAME_TAG_ROOM)
	{
		front = true;
	}
	else if (backCost > 0 && nameSize + backCost <= NAME_TAG_ROOM)
	{
		back = true;
	}
}

/**
 * Whether the shown tags keep their colour codes: when the name and the shown
 * tags with every code (`frontCoded`/`backCoded`: bytes, 0 when not shown)
 * still fit NAME_TAG_ROOM plus NAME_TAG_CODE_ROOM. Else they print in one
 * colour, as before 9 Dec, so a many-coloured tag never crowds the message
 * out of the chat line (#1139).
 */
stock bool NameTags_KeepCodes(int nameSize, int frontCoded, int backCoded)
{
	int size = nameSize;
	if (frontCoded > 0)
	{
		size += frontCoded + 1;
	}
	if (backCoded > 0)
	{
		size += backCoded + 1;
	}
	return size <= NAME_TAG_ROOM + NAME_TAG_CODE_ROOM;
}

/**
 * Most colour switches a gradient tag takes (#1357): one per run of letters,
 * so a long tag shades in steps. Nine extra switches are NAME_TAG_CODE_ROOM.
 */
#define NAME_TAG_GRADIENT_RUNS 10

/**
 * How many runs a gradient tag may take with `spare` bytes left (#1357): what
 * NAME_TAG_ROOM plus NAME_TAG_CODE_ROOM leaves after the name and the shown
 * tags as printed. The first switch stands in for the tag's own colour code,
 * every other one costs 7 bytes ("\x07RRGGBB"), at most NAME_TAG_GRADIENT_RUNS.
 */
stock int NameTags_GradientRuns(int spare)
{
	if (spare < 0)
	{
		spare = 0;
	}
	int runs = 1 + spare / 7;
	return runs > NAME_TAG_GRADIENT_RUNS ? NAME_TAG_GRADIENT_RUNS : runs;
}

/**
 * The words of a tag shaded by a gradient (#1343, #1357: a gradient or painted
 * name tag), as a chat line cannot move: `out` gets the words with a colour
 * switch ("\x07RRGGBB") before each run of letters, at most `runs` runs, the
 * first run in the first stop and the last in the last (Titan_GradientAt).
 * Spaces cost nothing and a UTF-8 character is never split. Returns the
 * switches written; 0 (and the words alone) without letters, stops or runs.
 */
stock int NameTags_GradientCodes(const char[] words, const int[] stops, int count, int runs, char[] out, int maxlen)
{
	int len = strlen(words);
	int letters = 0;
	for (int i = 0; i < len; i++)
	{
		int c = words[i] & 0xFF;
		if ((c & 0xC0) != 0x80 && c != ' ')
		{
			letters++;
		}
	}
	if (letters == 0 || count < 1 || runs < 1)
	{
		strcopy(out, maxlen, words);
		return 0;
	}
	if (runs > letters)
	{
		runs = letters;
	}
	int n = 0, letter = 0, run = -1, codes = 0;
	int rgb[3];
	char hex[8];
	for (int i = 0; i < len; i++)
	{
		int c = words[i] & 0xFF;
		if ((c & 0xC0) != 0x80 && c != ' ')
		{
			int mine = letter * runs / letters;
			letter++;
			if (mine != run)
			{
				run = mine;
				if (n + 8 >= maxlen)
				{
					break;
				}
				Titan_GradientAt(stops, count, runs > 1 ? float(mine) / float(runs - 1) : 0.0, rgb);
				FormatEx(hex, sizeof(hex), "%02X%02X%02X", rgb[0], rgb[1], rgb[2]);
				out[n++] = '\x07';
				for (int k = 0; k < 6; k++)
				{
					out[n++] = hex[k];
				}
				codes++;
			}
		}
		if (n + 1 >= maxlen)
		{
			break;
		}
		out[n++] = words[i];
	}
	out[n] = '\0';
	return codes;
}
