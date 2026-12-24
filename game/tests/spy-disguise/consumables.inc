// Added to titan-consumables/disguise.sp on the test server only (spy-disguise.sh).
public void Test_Look(int client, int look)
{
	int light = EntRefToEntIndex(g_iLight[client]);
	if (light > MaxClients)
	{
		RemoveEntity(light);
	}
	g_iLight[client] = INVALID_ENT_REFERENCE;
	g_bGlowingDust[client] = look != 0;
	g_iLightColor[client] = look;
	if (look != 0)
	{
		light = Player_CreateLight(client, look);
		g_iLight[client] = light == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(light);
	}
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	own[0] = g_iLight[client];
	enemy[0] = s_iLightCopy[client];
}
