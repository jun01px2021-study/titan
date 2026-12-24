// titan-plus: the limits and the names of the lost trail presets (titantf/titan#374). The API has the same
// limits and rules and cleans the name again (@hype/game-contract lost-presets.ts); a name is cleaned here
// too, so the menu shows at once what will be stored.
// No game calls here, so tests/test-titan-plus.sp can include it.

#define LOST_PRESETS_MAX 8
#define LOST_PRESET_NAME_MAX 24                          // characters
#define LOST_PRESET_NAME_LEN (LOST_PRESET_NAME_MAX * 4 + 1) // a character is at most four bytes

/**
 * One line, no control characters (colour codes), single spaces, at most LOST_PRESET_NAME_MAX characters.
 * False when nothing is left.
 */
bool Lost_CleanPresetName(const char[] text, char[] out, int maxlen)
{
	int written = 0, count = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		int c = text[i] & 0xFF;
		if (c == ' ' || (c >= 9 && c <= 13))
		{
			if (written == 0 || out[written - 1] == ' ')
			{
				continue;
			}
			c = ' ';
		}
		else if (c < 0x20 || c == 0x7F)
		{
			continue;
		}
		if ((c & 0xC0) != 0x80) // the first byte of a character: all of it must fit
		{
			int bytes = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
			if (count == LOST_PRESET_NAME_MAX || written + bytes >= maxlen)
			{
				break;
			}
			count++;
		}
		else if (written + 1 >= maxlen)
		{
			break;
		}
		out[written++] = c;
	}
	if (written > 0 && out[written - 1] == ' ')
	{
		written--;
	}
	out[written] = '\0';
	return written > 0;
}
