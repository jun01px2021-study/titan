// Added to titan-plus/disguise.sp on the test server only (spy-disguise.sh).
public void Test_Look(int client, int look)
{
	static const char colors[][] = { "", "FF0000", "0000FF", "00FF00" };
	g_Plus[client].loaded = true;
	g_Plus[client].plus = look != 0;
	g_Plus[client].trailType = look;
	strcopy(g_Plus[client].trailColor, sizeof(PlusState::trailColor), colors[look]);
	for (int i = 0; i < LOST_POINTS - 1; i++)
	{
		strcopy(g_sLost[client][i], LOST_VALUE_MAX, look == 0 ? "" : g_sLostParticles[look * 3 + i]);
	}
	Trail_Remove(client);
	Lost_Remove(client);
	if (look != 0 && !Titan_DisguiseOn(client))
	{
		Trail_Equip(client);
		Lost_Spawn(client);
	}
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	own[0] = g_iTrail[client];
	enemy[0] = s_iTrailCopy[client];
	for (int i = 0; i < LOST_POINTS; i++)
	{
		if (i < LOST_POINTS - 1)
		{
			own[1 + i] = g_iLostEntity[client][i];
		}
		enemy[1 + i] = s_iLostCopy[client][i];
	}
}
