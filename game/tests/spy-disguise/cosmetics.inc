// Added to titan-cosmetics/disguise_model.sp on the test server only (spy-disguise.sh). Look 4 is the Golden skin, 5 the Fox Tail.
public void Test_Look(int client, int look)
{
	static const char effects[][] = { "", "teleported_red", "teleported_blue", "teleported_blue", "teleported_red", "teleported_red" };
	int cls = Skin_ClassIndex(client);
	if (look == 0 || look == 3)
	{
		g_sSkins[client][cls][0] = '\0';
	}
	else if (look == 4)
	{
		strcopy(g_sSkins[client][cls], SKIN_VALUE_MAX, g_sStatueSkin[STATUE_GOLD]);
	}
	else if (look == 5)
	{
		strcopy(g_sSkins[client][cls], SKIN_VALUE_MAX, SKIN_FOX_TAIL);
	}
	else
	{
		strcopy(g_sSkins[client][cls], SKIN_VALUE_MAX, TF2_GetPlayerClass(client) == TFClass_Spy
			? "models/bots/spy/bot_spy.mdl" : "models/bots/soldier/bot_soldier.mdl");
	}
	g_Cos[client].loaded = true;
	SkinApply_Refresh(client, true);
	strcopy(g_Cos[client].respawn, sizeof(CosmeticsState::respawn), effects[look]);
	g_flRespawnReadyAt[client] = 0.0;
	Respawn_OnSpawn(client);
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	own[0] = g_iRespawnEffect[client];
	own[1] = g_iSkinWearable[client];
	enemy[0] = Test_RespawnCopy(client);
	enemy[1] = EntRefToEntIndex(s_iForEnemies[client]) > MaxClients ? s_iForEnemies[client] : Test_TailCopy(client);
	enemy[2] = Test_StatueCopy(client);
	friends[1] = s_iForFriends[client];
}

public void Test_Files(int client, bool files)
{
	TauntViewers_Set(client, files);
}

/** The skin over the hidden body or the tail on the plain one, their own or a disguise's, and the class model for who has not its files. */
public void Test_Skin(int client, int &skin, int &stand)
{
	skin = g_eSkinMode[client] == SkinMode_None ? DisguiseModel_Skin(client) : EntRefToEntIndex(g_iSkinWearable[client]);
	if (skin <= MaxClients)
	{
		skin = EntRefToEntIndex(Test_TailCopy(client));
	}
	stand = SkinViewers_Entity(client);
}
