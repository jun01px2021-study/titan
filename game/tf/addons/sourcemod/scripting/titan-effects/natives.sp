// titan-effects: natives of include/titan/effects.inc.

void Natives_Register()
{
	CreateNative("TitanEffects_Emote", Native_Emote);
	CreateNative("TitanEffects_DrawWeapon", Native_DrawWeapon);
	CreateNative("TitanEffects_ShowSprayMenu", Native_ShowSprayMenu);
	CreateNative("TitanEffects_HasRem", Native_HasRem);
	CreateNative("TitanEffects_HeadSprite", Native_HeadSprite);
}

static int Native_Client(int param)
{
	int client = GetNativeCell(param);
	if (!Effects_IsHuman(client))
	{
		ThrowNativeError(SP_ERROR_PARAM, "Invalid client %d", client);
	}
	return client;
}

public any Native_Emote(Handle plugin, int numParams)
{
	int client = Native_Client(1);
	char itemFunction[EFFECT_FN_LEN];
	GetNativeString(2, itemFunction, sizeof(itemFunction));
	return Emote_Use(client, itemFunction);
}

public any Native_DrawWeapon(Handle plugin, int numParams)
{
	int client = Native_Client(1);
	char itemFunction[EFFECT_FN_LEN];
	GetNativeString(2, itemFunction, sizeof(itemFunction));
	return Weapon_Draw(client, itemFunction);
}

public any Native_ShowSprayMenu(Handle plugin, int numParams)
{
	Spray_Menu(Native_Client(1));
	return 0;
}

public any Native_HasRem(Handle plugin, int numParams)
{
	return Rem_HasPlayable(Native_Client(1));
}

public any Native_HeadSprite(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	char unusual[96];
	int anchor = -1;
	// titan-hud asks for a disguised bot too (#1841).
	if (client >= 1 && client <= MaxClients)
	{
		anchor = EntRefToEntIndex(g_iEmoteAnchor[client]);
		if (anchor > MaxClients)
		{
			strcopy(unusual, sizeof(unusual), g_sEmoteUnusual[client]);
		}
		else
		{
			anchor = Disguise_Anchor(client);
			if (anchor > MaxClients)
			{
				Disguise_Unusual(client, unusual, sizeof(unusual));
			}
		}
	}
	SetNativeString(2, unusual, GetNativeCell(3));
	return anchor > MaxClients ? anchor : -1;
}
