// titan-supply: the camera of looting.sp. Third person while a player loots
// (#1043) and the supply drop camera (hold M2 + M3); afterwards everybody gets
// the view back they had before.

/** Third person for looting / the drop camera (#1043), and whether the player had it on before either started. */
bool g_bLootCamera[MAXPLAYERS + 1];
bool g_bCameraWasOn[MAXPLAYERS + 1];

/** Called before looting or the drop camera turns third person on: remember the player's own camera. */
void Looting_CameraCapture(int client)
{
	if (!g_bLootCamera[client] && !g_bViewingDrop[client])
	{
		g_bCameraWasOn[client] = g_bThirdPerson[client] || GetEntProp(client, Prop_Send, "m_nForceTauntCam") != 0;
	}
}

/** Once neither looting nor the drop camera needs it, back to first person unless the player chose third person. */
void Looting_CameraRestore(int client)
{
	if (!g_bLootCamera[client] && !g_bViewingDrop[client] && !g_bCameraWasOn[client] && !g_bThirdPerson[client]
		&& IsClientInGame(client))
	{
		Util_SetThirdPerson(client, false);
	}
}

void Looting_CameraOn(int client)
{
	Looting_CameraCapture(client);
	g_bLootCamera[client] = true;
	Util_SetThirdPerson(client, true);
}

void Looting_CameraOff(int client)
{
	if (g_bLootCamera[client])
	{
		g_bLootCamera[client] = false;
		Looting_CameraRestore(client);
	}
}

/** Hold M2 + M3: watch the supply drop from its own position. */
void Looting_DropViewOn(int client, int drop)
{
	Looting_CameraCapture(client);
	g_bViewingDrop[client] = true;
	SetClientViewEntity(client, drop);
	SetEntityMoveType(client, MOVETYPE_NONE);
	Util_SetThirdPerson(client, true);
}

void Looting_DropViewOff(int client)
{
	if (!g_bViewingDrop[client])
	{
		return;
	}
	g_bViewingDrop[client] = false;
	if (!IsClientInGame(client))
	{
		return;
	}
	SetClientViewEntity(client, client);
	if (IsPlayerAlive(client) && GetEntityMoveType(client) == MOVETYPE_NONE)
	{
		SetEntityMoveType(client, MOVETYPE_WALK);
	}
	Looting_CameraRestore(client);
}
