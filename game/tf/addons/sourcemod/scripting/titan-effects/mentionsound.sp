// titan-effects: the sound a player hears when somebody mentions them (#2013).
// titan-chat decides who was mentioned, by whom and how often (mentions.sp);
// this plays the player's own sound to that player only: the Mention Sound item
// in their loadout, else the free sound they picked in the settings, else
// Titan's own. A free sound staff switched off arrives here as Titan's own.
//
// The free sounds are a setting, never items. Their list in the shop's order is
// mention-sounds.ts in packages/contracts/src; the test
// scripts/game/mention-sounds.test.ts keeps the two the same.

#define MENTION_DIR_FORMAT "Titan2.1/Content/Items/107/%s.mp3"

/** File names of the free sounds, in the order the setting `mentionSound` counts them. */
static const char s_sFreeMentionSounds[][] =
{
	"free_titan",
	"free_skype",
	"free_teams",
	"free_discord",
	"free_whatsapp",
	"free_telegram",
	"free_slack",
	"free_msn",
	"free_icq",
	"free_steam"
};

/** The sound of `client` from their loadout and settings (cache.sp). */
void MentionSound_Load(int client)
{
	if (Cache_SlotString(client, "mentionsound", "function", g_sMentionSound[client], EFFECT_FN_LEN)
		&& Voice_IsSafeName(g_sMentionSound[client]))
	{
		return;
	}
	int choice;
	if (!TitanAPI_GetSetting(client, "mentionSound", choice) || choice < 0 || choice >= sizeof(s_sFreeMentionSounds))
	{
		choice = 0;
	}
	strcopy(g_sMentionSound[client], EFFECT_FN_LEN, s_sFreeMentionSounds[choice]);
}

/** Plays the mention sound of `client` to them alone. False when they hear none. */
bool MentionSound_Play(int client)
{
	if (!g_Settings[client].mentionSounds || g_Settings[client].mute || g_sMentionSound[client][0] == '\0')
	{
		return false;
	}
	char sound[PLATFORM_MAX_PATH];
	FormatEx(sound, sizeof(sound), MENTION_DIR_FORMAT, g_sMentionSound[client]);
	Sound_ToClient(sound, client, "", g_Settings[client].mentionVolume);
	LogMessage("Mention sound \"%s\" played to %N.", g_sMentionSound[client], client);
	return true;
}
