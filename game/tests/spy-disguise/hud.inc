// Added to titan-hud/unusual.sp on the test server only (spy-disguise.sh).
public void Test_Look(int client, int look)
{
	static const char titles[][] = { "", "Proud Target", "Own Spy Title", "New Title" };
	strcopy(g_Cache[client].ranks, sizeof(HudCache::ranks), titles[look]);
	g_Cache[client].loaded = true;
	g_Cache[client].level = 40 + look;
	g_iOverheadRgb[client][0] = look == 2 ? 0 : 255;
	g_iOverheadRgb[client][1] = 64 * look;
	g_iOverheadRgb[client][2] = look == 2 ? 255 : 0;
	g_iOverheadGradMode[client] = look == 1 ? TITAN_GRADIENT_SWEEP : TITAN_GRADIENT_NONE;
	g_iOverheadGradStops[client][0] = 0xFF0000;
	g_iOverheadGradStops[client][1] = 0x00FF00;
	g_iOverheadGradCount[client] = look == 1 ? 2 : 0;
	g_flOverheadGradPeriod[client] = 3.0;
	OverheadSize_SetPercent(client, look == 1 ? 150 : 100);
	s_iTitleKind[client] = look == 0 ? UNUSUAL_NONE : UNUSUAL_HAT;
	strcopy(s_sTitleSystem[client], sizeof(s_sTitleSystem[]), look == 0 ? "" : (look == 2 ? "superrare_plasma1" : "superrare_burning1"));
	s_flTitleOffset[client] = look == 0 ? 0.0 : Unusual_Offset(s_iTitleKind[client], s_sTitleSystem[client]);
	if (!Titan_DisguiseOn(client))
	{
		Unusual_Remove(client);
		Overhead_Update(client);
	}
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	int parts[40] = { INVALID_ENT_REFERENCE, ... };
	parts[0] = g_iOverhead[client];
	parts[1] = s_iEffect[client];
	parts[2] = s_iEffect[UNUSUAL_SPRITES + client];
	for (int i = 1; i < OverheadLetters_Count(client) && i < 37; i++)
	{
		parts[2 + i] = g_iOverheadLetter[client][i];
	}
	if (Titan_DisguiseOn(client))
	{
		enemy = parts;
	}
	else
	{
		own = parts;
	}
}

/** Whose level, title and badge `client` reads on the player they aim at. */
public int Test_Aim(int client, char[] title, int maxlen)
{
	int aimed, target = Target_Find(client, aimed);
	strcopy(title, maxlen, target > 0 && target <= MaxClients ? g_Cache[target].ranks : "");
	return target;
}

public void Test_Text(int client, char[] text, int maxlen)
{
	strcopy(text, maxlen, g_sOverheadText[client]);
}
