// The time zone a player picked on titan.tf (Settings > Preferences), for the
// stocks of common/utc.inc (#960). Section `profile`, docs/game/API.md.
#if defined _titan_common_zone_included
 #endinput
#endif
#define _titan_common_zone_included

#include <titan/api>
#include <titan/common/utc>

/**
 * Seconds ahead of UTC of the player's zone, and its short name ("SGT",
 * "UTC+5:45"). 0 and "UTC" when they saved none or their profile is not loaded.
 */
stock int Titan_PlayerZone(int client, char[] label, int maxlen)
{
	int offset;
	if (TitanAPI_GetInt(client, "profile.zone.offsetSeconds", offset)
		&& TitanAPI_GetString(client, "profile.zone.label", label, maxlen) && label[0] != '\0')
	{
		return offset;
	}
	strcopy(label, maxlen, "UTC");
	return 0;
}
