// titan-mvm: the upgrade stations of Machine Attacks (titantf/titan#787). Episodes 7 and 8 switch
// the station to scripts/ma_pu/*.txt (SetCustomUpgradesFile), and the player's own game draws the
// station from that file. TF2 does not put the file in the download list, and the maps do not pack
// it, so a player without it saw a station that did not match the server's. On every Machine
// Attacks map (mvm_ma_) each file of tf/scripts/ma_pu goes into the download list: players fetch
// them from the FastDL (sv_downloadurl) once, before they reach episode 7. Players who do not
// see every upgrade on the station panel buy from !upgrades (upgrade-menu.sp).
// Players who turn on auto-upgrade (!settings > General) get their cash spent on a class plan (autoupgrade.sp, #817, #1327).
// Each player has their own list on those maps (upgrade-lists.sp, #1675).
// The other MvM maps can have extended upgrades (upgrade-extended.sp, #1640).

#define UPGRADE_FILES_FOLDER "scripts/ma_pu"

#include "upgrade-menu.sp"
#include "autoupgrade.sp"
#include "upgrade-lists.sp"

/** Bots buy nothing on their own. On the test server they do (game/tests/upgrade-lists.sh); no release has that. */
bool Upgrade_IsBot(int client)
{
#if defined TITAN_BOTS_BUY
	return client < 1;
#else
	return IsFakeClient(client);
#endif
}

#if defined TITAN_BOTS_BUY
/** The test's log line for each upgrade a bot buys from the menu. Here, because the class names come after upgrade-menu.sp. */
void Upgrade_LogBought(int client, int place, const char[] attr, int slot, int paid, int cost)
{
	LogMessage("upgrades menu: %s place %d \"%s\" slot %d paid %d of %d",
		g_AutoClassNames[view_as<int>(TF2_GetPlayerClass(client))], place, attr, slot, paid, cost);
}
#endif

void UpgradeFiles_OnMapStart()
{
	UpgradeMenu_OnMapStart();
	UpLists_Reset();
	AutoUpgrade_OnMapStart();
	UpExt_OnMapStart();
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	if (strncmp(map, "mvm_ma_", 7, false) != 0)
	{
		return;
	}
	DirectoryListing dir = OpenDirectory(UPGRADE_FILES_FOLDER);
	if (dir == null)
	{
		return;
	}
	char name[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	FileType type;
	int added = 0;
	while (dir.GetNext(name, sizeof(name), type))
	{
		if (type != FileType_File || name[0] == '.')
		{
			continue;
		}
		int len = strlen(name);
		if (len < 4 || strcmp(name[len - 4], ".txt", false) != 0)
		{
			continue;
		}
		FormatEx(path, sizeof(path), "%s/%s", UPGRADE_FILES_FOLDER, name);
		AddFileToDownloadsTable(path);
		added++;
	}
	delete dir;
	LogMessage("titan-mvm: %d upgrade station files of %s in the download list", added, UPGRADE_FILES_FOLDER);
}
