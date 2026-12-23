// Natives for other plugins (include/titan/revives.inc): a marker for a
// player another plugin owns, such as the side quest's downed Medic (#1184).

void Api_Register()
{
	CreateNative("TitanRevives_AddMarker", Api_AddMarker);
	CreateNative("TitanRevives_IsActive", Api_IsActive);
	CreateNative("TitanRevives_IsHeld", Api_IsHeld);
	RegPluginLibrary("titan-revives");
}

public any Api_AddMarker(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return ThrowNativeError(SP_ERROR_NATIVE, "Invalid client %d", client);
	}
	if (!g_bActive || IsPlayerAlive(client) || GetClientTeam(client) <= 1)
	{
		return -1;
	}
	int marker = Markers_FindForOwner(client);
	if (marker != -1)
	{
		return marker;
	}
	float origin[3];
	GetNativeArray(2, origin, sizeof(origin));
	return Markers_CreateAt(client, origin, GetNativeCell(3), 0.0);
}

public any Api_IsActive(Handle plugin, int numParams)
{
	return g_bActive;
}

public any Api_IsHeld(Handle plugin, int numParams)
{
	return Hold_IsActive(GetNativeCell(1));
}
