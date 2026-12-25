#if defined _titan_common_setting_included
 #endinput
#endif
#define _titan_common_setting_included

#include <titan/api>

/**
 * Saves an on/off choice on the player's account now.
 *
 * For a plugin that also keeps the choice in a cookie of its own: titan-cosmetics
 * (server_choices.sp) keeps cookie and account the same with a look every few seconds, and
 * this call saves the pick of a player who leaves before that look (#668).
 *
 * Without titan-api, before the account is loaded, or with a website older than the setting
 * it does nothing. The cookie has the choice then and goes to the account later.
 *
 * @param client        Client index.
 * @param key           Key of the setting, such as "engineerPads".
 * @param on            The player's choice.
 */
stock void Titan_SaveSetting(int client, const char[] key, bool on)
{
	int saved;
	if (GetFeatureStatus(FeatureType_Native, "TitanAPI_GetSetting") == FeatureStatus_Available
		&& TitanAPI_GetSetting(client, key, saved) && (saved != 0) != on)
	{
		TitanAPI_SetSetting(client, key, on ? 1 : 0);
	}
}
