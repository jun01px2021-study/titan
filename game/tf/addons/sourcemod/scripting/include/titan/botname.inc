// A bot whose name is its own (#1864): titan-chat gives every other bot a random player name when it spawns.
// titan-server answers for the bot that stands in for the Titan Steam bot on the idle server
// (titan-server/idle-name.sp). Without titan-server no bot keeps its name.
#if defined _titan_botname_included
 #endinput
#endif
#define _titan_botname_included

/** True for a bot that other plugins must not rename. */
native bool Titan_BotKeepsName(int client);

stock void TitanBotName_MarkOptional()
{
	MarkNativeAsOptional("Titan_BotKeepsName");
}

stock bool TitanBotName_Keeps(int client)
{
	return GetFeatureStatus(FeatureType_Native, "Titan_BotKeepsName") == FeatureStatus_Available && Titan_BotKeepsName(client);
}
