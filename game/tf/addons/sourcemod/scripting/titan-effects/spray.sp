// titan-effects: emote sprays (legacy titan/item/type/spray.sp). The menu was
// only reachable through the "Item_EmoteSpray" consumable; titan-consumables
// opens it with TitanEffects_ShowSprayMenu, and `sprays` opens it directly.
// Players with `hideSprays` see no sprays of other players: neither these nor
// TF2's own (the "Player Decal" temp entity, after nosoop's spray_disabler);
// `titan_sprays_enabled 0` turns both off on the server.

#define SPRAY_DECAL_DIR "Titan2/Content/Items/emote/"

ConVar g_cvSprays;

void Spray_Init()
{
	RegConsoleCmd("sprays", Command_Sprays, "Place one of your equipped sprays");
	g_cvSprays = CreateConVar("titan_sprays_enabled", "1", "0 turns off every spray on this server: TF2 sprays and Titan spray items", _, true, 0.0, true, 1.0);
	AddTempEntHook("Player Decal", Hook_PlayerDecal);
}

/** Of `players`, those who see sprays of `sprayer`: everyone but who hides them. */
static int Spray_Viewers(int sprayer, const int[] players, int count, int[] out)
{
	int total;
	for (int i = 0; i < count; i++)
	{
		int viewer = players[i];
		if (viewer == sprayer || viewer < 1 || viewer > MaxClients || !g_Settings[viewer].hideSprays)
		{
			out[total++] = viewer;
		}
	}
	return total;
}

/**
 * TF2 sprays: none while `titan_sprays_enabled` is 0, else sent again without
 * the players who hide them (the sent copy passes here with nobody left out).
 */
public Action Hook_PlayerDecal(const char[] name, const int[] players, int count, float delay)
{
	if (!g_cvSprays.BoolValue)
	{
		return Plugin_Stop;
	}
	int sprayer = TE_ReadNum("m_nPlayer");
	int[] viewers = new int[count + 1];
	int total = Spray_Viewers(sprayer, players, count, viewers);
	if (total == count)
	{
		return Plugin_Continue;
	}
	if (total > 0)
	{
		float origin[3];
		TE_ReadVector("m_vecOrigin", origin);
		int entity = TE_ReadNum("m_nEntity");
		int hitbox = TE_IsValidProp("m_nHitbox") ? TE_ReadNum("m_nHitbox") : 0;
		TE_Start("Player Decal");
		TE_WriteVector("m_vecOrigin", origin);
		TE_WriteNum("m_nEntity", entity);
		TE_WriteNum("m_nPlayer", sprayer);
		if (TE_IsValidProp("m_nHitbox"))
		{
			TE_WriteNum("m_nHitbox", hitbox);
		}
		TE_Send(viewers, total, delay);
	}
	return Plugin_Stop;
}

public Action Command_Sprays(int client, int args)
{
	if (Effects_IsHuman(client))
	{
		Spray_Menu(client);
	}
	return Plugin_Handled;
}

void Spray_Menu(int client)
{
	if (!SlotMenu_Any(g_sSpray[client]))
	{
		PrintToChat(client, "%s You have no spray equipped. Equip one with !loadout.", CHAT_TAG);
		return;
	}
	Panel panel = SlotMenu_Panel("Sprays", g_sSpray[client], g_sSprayLabel[client], IsPlayerAlive(client));
	TitanMenu_PageEnd(panel, false, false);
	panel.Send(client, Spray_MenuHandler, MENU_TIME_FOREVER);
	delete panel;
}

public int Spray_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select || !Effects_IsHuman(client) || item < 1 || item > EFFECT_SLOTS)
	{
		return 0;
	}
	if (g_sSpray[client][item - 1][0] != '\0')
	{
		Spray_Place(client, g_sSpray[client][item - 1]);
	}
	else
	{
		PrintToChat(client, "%sYou do not have any items equipped in this slot.", C_RED);
	}
	return 0;
}

public bool Spray_TraceFilter(int entity, int mask, int client)
{
	return entity != client && (entity > MaxClients || entity == 0);
}

/** Legacy Client_Spray: world decal where the player aims + hologram sound (or their Spray Sound). */
void Spray_Place(int client, const char[] itemFunction)
{
	if (!Voice_IsSafeName(itemFunction))
	{
		return;
	}
	// The menu can still be open after a death.
	if (!IsPlayerAlive(client))
	{
		PrintToChat(client, "%s You must be alive to use a spray.", CHAT_TAG);
		return;
	}
	if (!g_cvSprays.BoolValue)
	{
		PrintToChat(client, "%sSprays are turned off on this server.", C_RED);
		return;
	}
	float eyes[3];
	float angles[3];
	float pos[3];
	GetClientEyePosition(client, eyes);
	GetClientEyeAngles(client, angles);
	Handle trace = TR_TraceRayFilterEx(eyes, angles, MASK_ALL, RayType_Infinite, Spray_TraceFilter, client);
	bool hit = TR_DidHit(trace);
	if (hit)
	{
		TR_GetEndPosition(pos, trace);
	}
	delete trace;
	if (!hit)
	{
		return;
	}
	char decal[PLATFORM_MAX_PATH];
	Format(decal, sizeof(decal), "%s%s.vmt", SPRAY_DECAL_DIR, itemFunction);
	TE_Start("BSP Decal");
	TE_WriteVector("m_vecOrigin", pos);
	TE_WriteNum("m_nEntity", 0);
	TE_WriteNum("m_nIndex", PrecacheDecal(decal));
	int[] players = new int[MaxClients];
	int count;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsFakeClient(i))
		{
			players[count++] = i;
		}
	}
	int[] viewers = new int[MaxClients];
	int total = Spray_Viewers(client, players, count, viewers);
	char material[PLATFORM_MAX_PATH];
	FormatEx(material, sizeof(material), "materials/%s", decal);
	total = Visible_Filter(material, viewers, total);
	Visible_Tell(client, material);
	if (total == 0)
	{
		return;
	}
	TE_Send(viewers, total);
	// The sprayer's Spray Sound item instead, for who hears item sounds (#306).
	int[] others = new int[MaxClients];
	int left = SpraySound_Play(client, viewers, total, others);
	if (left == 0)
	{
		return;
	}
	// Emitted twice on purpose (legacy: doubles the loudness of a quiet sample).
	EmitSound(others, left, SOUND_SPRAY, client, SNDCHAN_BODY, _, _, 1.0, 100);
	EmitSound(others, left, SOUND_SPRAY, client, SNDCHAN_BODY, _, _, 1.0, 100);
}
