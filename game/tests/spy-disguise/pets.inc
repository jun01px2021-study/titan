// Added to pets_tf2/disguise.sp on the test server only (spy-disguise.sh).
public void Test_Look(int client, int look)
{
	int skip = look;
	PetItem none;
	g_Item[client] = none;
	g_Type[client] = 0;
	for (int i = 1; look != 0 && i <= g_PetCount; i++)
	{
		if (!g_Pet[i].missing && !g_Pet[i].staff && --skip == 0)
		{
			g_Item[client].filled = true;
			g_Item[client].species = i;
			g_Item[client].skin = -1;
			break;
		}
	}
	g_Skin[client] = 0;
	g_Dye[client] = 0;
	if (s_CopyType[client] == 0)
	{
		KillPet(client, false);
		if (Item_Filled(client))
			SpawnPet(client);
	}
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	if (s_CopyType[client] == 0)
		own[0] = g_PetRef[client];
	else
		enemy[0] = g_PetRef[client];
}
