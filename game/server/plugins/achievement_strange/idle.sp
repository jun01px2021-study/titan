// Instant Achievement + Strange Farming: idle players go to the opposing spawn; configs/strange_config.txt.

// ===========================================================================
// Strange farming: idle players go to the opposing team's spawn
// ===========================================================================

// Index into g_SpawnPoints / g_IdleColors for a team, or -1 when not on RED or BLU.
int TeamIndex(int team)
{
	if (team == 2) {
		return 0;
	}
	if (team == 3) {
		return 1;
	}
	return -1;
}

bool SkipForIdle(int client)
{
	return (g_IdleConfig & IDLE_IgnoreBots) && IsFakeClient(client);
}

public Action Timer_IdleCheck(Handle timer)
{
	if (!g_cvEnabled.BoolValue) {
		return Plugin_Continue;
	}

	for (int i = 1; i <= MaxClients; i++) {
		if (!IsClientInGame(i) || SkipForIdle(i) || IsUnlocking(i)) {
			continue;
		}
		if (GetClientTeam(i) <= 1 || !IsPlayerAlive(i)) {
			continue;
		}

		if (GetClientButtons(i) != 0) {
			g_NoInputTime[i] = 0.0;
			if (g_IsIdle[i]) {
				ReturnFromIdle(i);
			}
			continue;
		}

		if (g_IsIdle[i]) {
			continue;
		}
		g_NoInputTime[i] += IDLE_TICK;
		if (g_NoInputTime[i] > g_IdleTime) {
			g_IsIdle[i] = true;
			if (g_IdleConfig & IDLE_KillPlayerOnIdle) {
				ForcePlayerSuicide(i); // respawns at the opposing spawn (Event_Spawn)
			}
		}
	}
	return Plugin_Continue;
}

void ReturnFromIdle(int client)
{
	g_IsIdle[client] = false;
	g_NoInputTime[client] = 0.0;
	if (!IsPlayerAlive(client)) {
		return;
	}
	if (g_IdleConfig & IDLE_RespawnPlayerOnReturn) {
		TF2_RespawnPlayer(client); // Event_Spawn restores movement and colour
	} else {
		SetEntityMoveType(client, MOVETYPE_WALK);
		SetEntityRenderColor(client, 255, 255, 255, 255);
		SetEntityRenderMode(client, RENDER_NORMAL);
	}
}

// Hides the kill feed line of idle players' deaths.
public Action Event_DeathPre(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_cvEnabled.BoolValue) {
		return Plugin_Continue;
	}
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && g_IsIdle[client]) {
		event.BroadcastDisabled = true;
	}
	return Plugin_Continue;
}

// Idle players respawn at once.
public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_cvEnabled.BoolValue) {
		return;
	}
	if (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) {
		return;
	}
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client <= 0 || !g_IsIdle[client]) {
		return;
	}
	int own = TeamIndex(GetClientTeam(client));
	if (own >= 0 && !IsVectorEmpty(g_SpawnPoints[1 - own])) {
		CreateTimer(0.01, Timer_Respawn, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_Respawn(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && IsClientInGame(client) && GetClientTeam(client) > 1) {
		TF2_RespawnPlayer(client);
	}
	return Plugin_Stop;
}

// Learns each team's spawn from its first spawn on the map; sends idle players to the
// opposing spawn and applies the idle settings.
public void Event_Spawn(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_cvEnabled.BoolValue) {
		return;
	}
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client <= 0 || !IsClientInGame(client) || !IsPlayerAlive(client) || SkipForIdle(client)) {
		return;
	}
	int own = TeamIndex(GetClientTeam(client));
	if (own < 0) {
		return;
	}

	if (IsVectorEmpty(g_SpawnPoints[own]) && !g_IsIdle[client]) {
		GetClientAbsOrigin(client, g_SpawnPoints[own]);
	}

	if (!g_IsIdle[client]) {
		if (!IsUnlocking(client) && GetEntityMoveType(client) == MOVETYPE_NONE) {
			SetEntityMoveType(client, MOVETYPE_WALK);
		}
		if (g_IdleConfig & IDLE_ColorIdlePlayer) {
			SetEntityRenderColor(client, 255, 255, 255, 255);
			SetEntityRenderMode(client, RENDER_NORMAL);
		}
		return;
	}

	int enemy = 1 - own;
	if (!IsVectorEmpty(g_SpawnPoints[enemy])) {
		float noVelocity[3];
		TeleportEntity(client, g_SpawnPoints[enemy], NULL_VECTOR, noVelocity);
	}
	if (g_IdleConfig & IDLE_ColorIdlePlayer) {
		SetEntityRenderColor(client, g_IdleColors[own][0], g_IdleColors[own][1], g_IdleColors[own][2], g_IdleColors[own][3]);
		SetEntityRenderMode(client, g_IdleColors[own][3] < 255 ? RENDER_TRANSALPHA : RENDER_NORMAL);
	}
	if (g_IdleConfig & IDLE_DisableMovement) {
		SetEntityMoveType(client, MOVETYPE_NONE);
	}
	if (g_IdleConfig & IDLE_RemoveWeapons) {
		TF2_RemoveAllWeapons(client);
	}
	if (g_IdleConfig & IDLE_NearDeath) {
		SetEntityHealth(client, 10);
	}
}

bool IsVectorEmpty(const float vec[3])
{
	return FloatAbs(vec[0]) < 0.1 && FloatAbs(vec[1]) < 0.1 && FloatAbs(vec[2]) < 0.1;
}

// ---------------------------------------------------------------------------
// Config: configs/strange_config.txt
// ---------------------------------------------------------------------------

void LoadConfig()
{
	g_IdleConfig = 0;
	g_IdleTime = 60.0;
	for (int t = 0; t < 2; t++) {
		for (int c = 0; c < 4; c++) {
			g_IdleColors[t][c] = 255;
		}
	}

	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), CONFIG_PATH);
	if (!FileExists(path)) {
		LogError("%s is missing: idle players use the defaults (60 s, no extra settings).", path);
		return;
	}

	SMCParser parser = new SMCParser();
	parser.OnKeyValue = Config_KeyValue;
	SMCError err = parser.ParseFile(path);
	delete parser;
	if (err != SMCError_Okay) {
		LogError("Could not read %s (error %d).", path, err);
	}

	// Colouring stays off while both colours are plain white.
	bool coloured = false;
	for (int t = 0; t < 2; t++) {
		for (int c = 0; c < 4; c++) {
			if (g_IdleColors[t][c] != 255) {
				coloured = true;
			}
		}
	}
	if (!coloured) {
		g_IdleConfig &= ~IDLE_ColorIdlePlayer;
	}
}

public SMCResult Config_KeyValue(SMCParser smc, const char[] key, const char[] value, bool key_quotes, bool value_quotes)
{
	if (StrEqual(key, "Idle Time", false)) {
		g_IdleTime = StringToFloat(value);
	} else if (StrEqual(key, "Spawn Location 1", false) || StrEqual(key, "Spawn Location 2", false)) {
		int t = StrEqual(key, "Spawn Location 2", false) ? 1 : 0;
		char parts[3][16];
		ExplodeString(value, " ", parts, sizeof(parts), sizeof(parts[]));
		for (int k = 0; k < 3; k++) {
			g_SpawnPoints[t][k] = StringToFloat(parts[k]);
		}
	} else if (StrEqual(key, "Idle Colors 1", false) || StrEqual(key, "Idle Colors 2", false)) {
		int t = StrEqual(key, "Idle Colors 2", false) ? 1 : 0;
		char parts[4][8];
		ExplodeString(value, " ", parts, sizeof(parts), sizeof(parts[]));
		for (int c = 0; c < 4; c++) {
			g_IdleColors[t][c] = StringToInt(parts[c]);
		}
	} else {
		int bit = 0;
		if (StrEqual(key, "Disable Movement", false)) {
			bit = IDLE_DisableMovement;
		} else if (StrEqual(key, "Remove Weapons", false)) {
			bit = IDLE_RemoveWeapons;
		} else if (StrEqual(key, "Kill Players", false)) {
			bit = IDLE_KillPlayerOnIdle;
		} else if (StrEqual(key, "Respawn Player On Return", false)) {
			bit = IDLE_RespawnPlayerOnReturn;
		} else if (StrEqual(key, "Color Idle Players", false)) {
			bit = IDLE_ColorIdlePlayer;
		} else if (StrEqual(key, "Near Death", false)) {
			bit = IDLE_NearDeath;
		} else if (StrEqual(key, "Ignore Bots", false)) {
			bit = IDLE_IgnoreBots;
		}
		if (bit != 0 && StringToInt(value) != 0) {
			g_IdleConfig |= bit;
		}
	}
	return SMCParse_Continue;
}
