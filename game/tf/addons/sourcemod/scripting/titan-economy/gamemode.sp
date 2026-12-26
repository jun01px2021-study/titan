// Game mode detection used by the XP rules (legacy titan/stock/gamemode.sp):
// map prefixes and the `sm_servertype` cvar.

bool Gamemode_MapContains(const char[] needle)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	return StrContains(map, needle, false) != -1;
}

bool Gamemode_ServerTypeContains(const char[] needle)
{
	char type[64];
	Economy_GetServerType(type, sizeof(type));
	return StrContains(type, needle, false) != -1;
}

bool Gamemode_IsMvM()
{
	return Gamemode_MapContains("mvm_") || Gamemode_ServerTypeContains("Attack on Teufort");
}

bool Gamemode_PlayingMvM()
{
	return GameRules_GetProp("m_bPlayingMannVsMachine") != 0;
}

bool Gamemode_IsBowling()
{
	return Gamemode_MapContains("bowl_");
}

bool Gamemode_IsZombie()
{
	return Gamemode_ServerTypeContains("Zombie");
}

/** Idle / sandbox servers: play pays nothing (include/titan/nopay.inc, #1728). */
bool Gamemode_IsFarm()
{
	return TitanNoPay_Is();
}

/** MvM wave counters (tf_objective_resource). */
int Gamemode_MvMWave(bool total)
{
	int resource = FindEntityByClassname(-1, "tf_objective_resource");
	if (resource == -1)
	{
		return 0;
	}
	return GetEntProp(resource, Prop_Send, total ? "m_nMannVsMachineMaxWaveCount" : "m_nMannVsMachineWaveCount");
}

/** A giant robot: miniboss flag or giant size, never its name (titan/giant.inc, #812). */
bool Gamemode_IsGiantBot(int bot)
{
	return Titan_IsGiant(bot);
}

/** Humans in game (legacy GetPlayerCount). */
int Gamemode_HumanCount()
{
	return Titan_CountPlayers();
}

/** AFK, by `!afk` or the idle detector (include/titan/afk.inc). */
bool Gamemode_IsIdle(int client)
{
	return TitanAfk_IsAway(client);
}
