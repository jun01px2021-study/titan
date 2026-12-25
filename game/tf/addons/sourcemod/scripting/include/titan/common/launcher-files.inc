// Does a player have the files of the Titan Core pack? Titan Launcher keeps them up to date and tells the account
// (titan-server/packwarn.sp). Everybody else fetches each file of the download list one by one before the first join
// (titantf/titan#1690), so what only looks nicer is shown to those who have it. Include <titan/api> first.
#if defined _titan_common_launcher_files_included
 #endinput
#endif
#define _titan_common_launcher_files_included

/** False too while the account is not loaded. */
stock bool Titan_HasLauncherFiles(int client)
{
	int core = 0;
	return GetFeatureStatus(FeatureType_Native, "TitanAPI_GetSetting") == FeatureStatus_Available
		&& TitanAPI_GetSetting(client, "contentCore", core) && core != 0;
}

/** Every player in the game has them; bots do not count. */
stock bool Titan_AllHaveLauncherFiles()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsFakeClient(i) && !Titan_HasLauncherFiles(i))
		{
			return false;
		}
	}
	return true;
}
