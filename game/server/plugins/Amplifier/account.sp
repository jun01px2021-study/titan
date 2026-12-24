// Amplifier: the choice of !amp is the setting `amplifier` of the player's account, so it follows them to every
// titan.tf server that has the Amplifier (titantf/titan#1828). Included by ../Amplifier.sp. Without titan-api, or
// before the account is loaded, a choice lasts until the player leaves, as before.

#define AMP_SETTING "amplifier"

/** The account's choice. False while it is not known, or the website is older than the setting. */
static bool Account_Get(int client, int &on)
{
	return GetFeatureStatus(FeatureType_Native, "TitanAPI_GetSetting") == FeatureStatus_Available
		&& TitanAPI_GetSetting(client, AMP_SETTING, on);
}

void Account_Read(int client)
{
	int on;
	if (Account_Get(client, on))
	{
		g_bWants[client] = on != 0;
	}
}

/** After a pick in !amp. */
void Account_Save(int client)
{
	int on;
	if (Account_Get(client, on) && (on != 0) != g_bWants[client])
	{
		TitanAPI_SetSetting(client, AMP_SETTING, g_bWants[client] ? 1 : 0);
	}
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	Account_Read(client);
}

public void TitanAPI_OnPlayerSectionUpdated(int client, const char[] section)
{
	if (StrEqual(section, "settings"))
	{
		Account_Read(client);
	}
}
