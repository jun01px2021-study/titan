// Added to titan-effects/disguise.sp on the test server only (spy-disguise.sh).
public void Test_Look(int client, int look)
{
	static const char trails[][] = { "", "materials/sprites/laserbeam.vmt", "materials/sprites/physbeam.vmt", "materials/sprites/physbeam.vmt" };
	static const char emotes[][] = { "", "materials/sprites/glow01.vmt", "materials/sprites/light_glow02.vmt", "materials/sprites/light_glow02.vmt" };
	strcopy(g_sTrail[client], sizeof(g_sTrail[]), trails[look]);
	Trail_OnLoadoutChanged(client);
	Emote_Remove(client, true);
	if (look != 0)
	{
		Emote_Create(client, emotes[look]);
		strcopy(g_sEmoteUnusual[client], sizeof(g_sEmoteUnusual[]), look == 2 ? "hat superrare_plasma1" : "hat superrare_burning1");
	}
}

static int Test_Sprite(int ref)
{
	int anchor = EntRefToEntIndex(ref), sprite = -1;
	while (anchor > MaxClients && (sprite = FindEntityByClassname(sprite, "env_sprite")) != -1)
	{
		if (GetEntPropEnt(sprite, Prop_Data, "m_pParent") == anchor)
		{
			return EntIndexToEntRef(sprite);
		}
	}
	return INVALID_ENT_REFERENCE;
}

public void Test_Parts(int client, int own[40], int enemy[40], int friends[40])
{
	own[0] = g_iTrail[client];
	own[1] = Test_Sprite(g_iEmoteAnchor[client]);
	enemy[0] = s_iTrailCopy[client];
	enemy[1] = Test_Sprite(s_iAnchorCopy[client]);
}
