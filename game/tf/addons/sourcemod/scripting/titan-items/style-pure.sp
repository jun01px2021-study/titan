// titan-items: the item style rules without game state (style.sp, #1678), so
// tests/test-titan-items-style.sp can run them. The styles a copy offers come
// from the server with the item (`styles` of GET .../inventory/:id): an id, the
// two choices in words (the default first) and which one is on. The selected
// item keeps them as one text, a row per style:
//   "level;Level hidden;Show level;0|still;Moving colours;Still colours;1"

/** Styles one copy can offer (ITEM_STYLES in @hype/contracts/item-styles). */
#define STYLE_ROWS_MAX  3
#define STYLE_ID_LEN    16
#define STYLE_WORDS_LEN 32
/** Room for STYLE_ROWS_MAX rows. */
#define STYLE_PACK_LEN  (STYLE_ROWS_MAX * (STYLE_ID_LEN + 2 * STYLE_WORDS_LEN + 4))

/** Take the two separators out of a word of a row. */
stock void Style_CleanWord(char[] word, int maxlen)
{
	ReplaceString(word, maxlen, ";", "");
	ReplaceString(word, maxlen, "|", "");
	TrimString(word);
}

/** Add one style to `pack`; false (and no change) when a part is missing or it has no room. */
stock bool Style_Pack(char[] pack, int maxlen, const char[] id, const char[] off, const char[] on, bool isOn)
{
	char words[3][STYLE_WORDS_LEN];
	strcopy(words[0], STYLE_ID_LEN, id);
	strcopy(words[1], sizeof(words[]), off);
	strcopy(words[2], sizeof(words[]), on);
	for (int i = 0; i < sizeof(words); i++)
	{
		Style_CleanWord(words[i], sizeof(words[]));
		if (words[i][0] == '\0')
		{
			return false;
		}
	}
	char row[STYLE_ID_LEN + 2 * STYLE_WORDS_LEN + 8];
	FormatEx(row, sizeof(row), "%s%s;%s;%s;%d", pack[0] == '\0' ? "" : "|", words[0], words[1], words[2], isOn ? 1 : 0);
	if (strlen(pack) + strlen(row) >= maxlen)
	{
		return false;
	}
	StrCat(pack, maxlen, row);
	return true;
}

/** Read style `index` (from 0) of a pack; false past the last one. */
stock bool Style_Row(const char[] pack, int index, char[] id, int idLen, char[] off, int offLen, char[] on, int onLen, bool &isOn)
{
	if (pack[0] == '\0' || index < 0 || index >= STYLE_ROWS_MAX)
	{
		return false;
	}
	char rows[STYLE_ROWS_MAX][STYLE_ID_LEN + 2 * STYLE_WORDS_LEN + 8];
	if (index >= ExplodeString(pack, "|", rows, sizeof(rows), sizeof(rows[])))
	{
		return false;
	}
	char words[4][STYLE_WORDS_LEN];
	if (ExplodeString(rows[index], ";", words, sizeof(words), sizeof(words[])) != 4)
	{
		return false;
	}
	strcopy(id, idLen, words[0]);
	strcopy(off, offLen, words[1]);
	strcopy(on, onLen, words[2]);
	isOn = words[3][0] == '1';
	return true;
}

/** The menu item info of one choice: "<style>|<0 or 1>|<inventory id>". */
stock void Style_Info(const char[] style, bool on, const char[] inventoryId, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "%s|%d|%s", style, on ? 1 : 0, inventoryId);
}

/** Read Style_Info back; false when it is not one. */
stock bool Style_ReadInfo(const char[] info, char[] style, int styleLen, bool &on, char[] inventoryId, int idLen)
{
	char parts[3][STYLE_WORDS_LEN];
	if (ExplodeString(info, "|", parts, sizeof(parts), sizeof(parts[])) != 3 || parts[0][0] == '\0' || parts[2][0] == '\0')
	{
		return false;
	}
	strcopy(style, styleLen, parts[0]);
	on = parts[1][0] == '1';
	strcopy(inventoryId, idLen, parts[2]);
	return true;
}
