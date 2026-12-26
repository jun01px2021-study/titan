// The name of the loadout preset a player uses, the same in every menu (#2024).
#if defined _titan_loadout_preset_included
	#endinput
#endif
#define _titan_loadout_preset_included

#include <titan/api>
#include <titan/common/string>

/** Names have 32 characters, at most 63 bytes. */
#define TITAN_PRESET_NAME_LEN 64

/** The name a preset has until its owner gives it one: A to Z, then "Preset 27". */
stock void TitanPreset_Letter(int preset, char[] out, int maxlen)
{
	if (preset >= 0 && preset < 26)
	{
		FormatEx(out, maxlen, "%c", 'A' + preset);
	}
	else
	{
		FormatEx(out, maxlen, "Preset %d", preset + 1);
	}
}

/** The preset in use on this server: the player's own name for it, else its letter. Needs titan-api. */
stock void TitanPreset_Name(int client, int preset, char[] out, int maxlen)
{
	if (TitanAPI_GetString(client, "loadout.name", out, maxlen))
	{
		Titan_RemoveHexColors(out, maxlen);
		TrimString(out);
		if (out[0] != '\0')
		{
			return;
		}
	}
	TitanPreset_Letter(preset, out, maxlen);
}
