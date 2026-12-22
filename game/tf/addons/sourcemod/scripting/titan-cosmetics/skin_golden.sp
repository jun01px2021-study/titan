// titan-cosmetics: the Golden skin (titantf/titan#1346): a gold body the whole
// time and a gold statue on death.
//
// Alive: the class's statue model (the stock class model pointed at the stock
// Saxxy statue material; models/titan/golden/, made by scripts/game/
// golden-models.py, on disk from game/server/setup-golden.sh, in the downloads
// table from SkinGolden_OnMapStart) is a wearable merged onto the hidden class
// model, the way the robot skins show (skin_apply.sp). It was the player's
// custom model before, and players saw only the ragdoll gold. Without a
// wearable it still is the custom model. Weapons and wearables keep a gold tint
// (Titan_ColorBody); a class whose statue model is not on the server gets the
// tint on the body too. Off while disguised or cloaked.
//
// Death: the statue model becomes the custom model, which the ragdoll is made
// from, and the ragdoll is swapped for the Saxxy gold statue (include/titan/
// common/ragdoll.inc). The next spawn takes it off and puts the skin on again.
//
// Log: what a living Golden player really wears, read back from the player 1
// and 10 seconds after it goes on, once per class and map; an error when that
// is not the statue model. `sm_golden_check` (server console) puts Golden on
// the living bots for 3 seconds and logs the same, for a server where nobody
// wears it.

#define SKIN_GOLD_R 255
#define SKIN_GOLD_G 196
#define SKIN_GOLD_B 48
#define SKIN_GOLD_DIR "models/titan/golden/"
#define SKIN_GOLD_VMT "materials/models/titan/golden/gold.vmt"
#define SKIN_GOLD_CHECK_SECONDS 3.0

/** TFClassType -> the statue model's file name (models/titan/golden/<name>.mdl). */
char g_sSkinGoldClass[][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer" };
/** The class's statue model is on this server, precached and in the downloads table (this map). */
bool g_bSkinGoldReady[sizeof(g_sSkinGoldClass)];
/** Classes whose living Golden body is logged already, one bit per class (this map). */
int g_iSkinGoldLogged[MAXPLAYERS + 1];

void SkinGolden_Init()
{
	RegServerCmd("sm_golden_check", Command_SkinGoldCheck, "Put the Golden skin on the living bots for 3 seconds and log what they wear (#1346)");
}

void SkinGolden_Reset(int client)
{
	g_iSkinGoldLogged[client] = 0;
}

/**
 * Map start: each class's statue model whose files are all on the server goes
 * into the downloads table and is precached, with the one material they share.
 */
void SkinGolden_OnMapStart()
{
	static const char parts[][] = { ".mdl", ".vvd", ".dx90.vtx", ".phy" };
	char path[PLATFORM_MAX_PATH];
	int ready = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		g_iSkinGoldLogged[client] = 0;
	}
	for (int c = 1; c < sizeof(g_sSkinGoldClass); c++)
	{
		g_bSkinGoldReady[c] = true;
		for (int i = 0; i < sizeof(parts) && g_bSkinGoldReady[c]; i++)
		{
			FormatEx(path, sizeof(path), "%s%s%s", SKIN_GOLD_DIR, g_sSkinGoldClass[c], parts[i]);
			g_bSkinGoldReady[c] = FileExists(path, true);
		}
		if (!g_bSkinGoldReady[c])
		{
			continue;
		}
		for (int i = 0; i < sizeof(parts); i++)
		{
			FormatEx(path, sizeof(path), "%s%s%s", SKIN_GOLD_DIR, g_sSkinGoldClass[c], parts[i]);
			AddFileToDownloadsTable(path);
		}
		FormatEx(path, sizeof(path), "%s%s.mdl", SKIN_GOLD_DIR, g_sSkinGoldClass[c]);
		g_bSkinGoldReady[c] = PrecacheModel(path, true) > 0;
		ready += g_bSkinGoldReady[c] ? 1 : 0;
	}
	if (ready > 0 && FileExists(SKIN_GOLD_VMT, true))
	{
		AddFileToDownloadsTable(SKIN_GOLD_VMT);
	}
	else if (ready > 0)
	{
		LogError("Golden skin: %s's material is missing; the statue models are off this map.", SKIN_GOLD_DIR);
		for (int c = 0; c < sizeof(g_sSkinGoldClass); c++)
		{
			g_bSkinGoldReady[c] = false;
		}
	}
}

/** The statue model of the player's class into `model`; false when that class has none on this server. */
bool SkinGolden_Model(int client, char[] model, int maxlen)
{
	int cls = view_as<int>(TF2_GetPlayerClass(client));
	if (cls <= 0 || cls >= sizeof(g_sSkinGoldClass) || !g_bSkinGoldReady[cls])
	{
		return false;
	}
	FormatEx(model, maxlen, "%s%s.mdl", SKIN_GOLD_DIR, g_sSkinGoldClass[cls]);
	return true;
}

/** One of our statue models is the player's custom model now. */
bool SkinGolden_WearsModel(int client)
{
	char current[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", current, sizeof(current));
	return StrContains(current, SKIN_GOLD_DIR, false) == 0;
}

static void SkinGolden_SetModel(int client, const char[] model)
{
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", model[0] != '\0' ? 1 : 0);
}

void SkinGolden_Put(int client)
{
	Titan_ColorBody(client, SKIN_GOLD_R, SKIN_GOLD_G, SKIN_GOLD_B, 255);
	g_eSkinMode[client] = SkinMode_Golden;
	char model[PLATFORM_MAX_PATH];
	if (SkinGolden_Model(client, model, sizeof(model)))
	{
		// Made after the tint, so it stays white: the statue material is the gold already.
		int wearable = SkinApply_GiveWearable(client, PrecacheModel(model, true));
		if (wearable != -1)
		{
			g_iSkinWearable[client] = EntIndexToEntRef(wearable);
			SetEntProp(client, Prop_Send, "m_nRenderFX", SKIN_RENDERFX_HIDDEN);
		}
		else
		{
			SkinGolden_SetModel(client, model);
			SetEntityRenderColor(client, 255, 255, 255, 255);
		}
	}
	SkinGolden_Watch(client);
}

/** Takes Golden off (SkinApply_Remove, which removed the wearable already). */
void SkinGolden_Remove(int client)
{
	if (SkinGolden_WearsModel(client))
	{
		SkinGolden_SetModel(client, "");
	}
	SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
	// The body colour the player chose (white when none), as on every resupply.
	Titan_ColorBody(client, g_Cos[client].bodyR, g_Cos[client].bodyG, g_Cos[client].bodyB, 255);
	g_eSkinMode[client] = SkinMode_None;
}

/** Death, or a Dead Ringer's fake one: the engine makes the ragdoll after player_death, so it turns gold next frame. */
void SkinGolden_OnDeath(int client, bool feign)
{
	char model[PLATFORM_MAX_PATH];
	if (!feign)
	{
		SkinApply_KillWearable(client);
		SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
		if (SkinGolden_Model(client, model, sizeof(model)) && !SkinApply_ForeignModel(client))
		{
			SkinGolden_SetModel(client, model);
			SetEntityRenderColor(client, 255, 255, 255, 255);
		}
	}
	RequestFrame(Frame_SkinGoldRagdoll, GetClientUserId(client));
}

public void Frame_SkinGoldRagdoll(int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsClientInGame(client))
	{
		return;
	}
	bool statue = Titan_GoldRagdoll(client);
	if (IsFakeClient(client))
	{
		LogMessage("Golden skin: a bot died as %s, gold statue ragdoll: %s.", g_sClassNames[Skin_ClassIndex(client)], statue ? "yes" : "no");
	}
}

/**
 * The model the living player shows, into `model`, read back from the player:
 * the skin wearable's while it hides the class model, else the custom model.
 * True when that is a statue model.
 */
bool SkinGolden_Shows(int client, char[] model, int maxlen)
{
	model[0] = '\0';
	int wearable = EntRefToEntIndex(g_iSkinWearable[client]);
	bool worn = wearable > MaxClients && IsValidEntity(wearable) && GetEntPropEnt(wearable, Prop_Send, "m_hOwnerEntity") == client;
	bool hidden = GetEntProp(client, Prop_Send, "m_nRenderFX") == SKIN_RENDERFX_HIDDEN;
	if (worn && hidden)
	{
		int table = FindStringTable("modelprecache");
		int index = GetEntProp(wearable, Prop_Send, "m_nModelIndexOverrides", _, 0);
		if (table != INVALID_STRING_TABLE && index > 0 && index < GetStringTableNumStrings(table))
		{
			ReadStringTable(table, index, model, maxlen);
		}
	}
	else if (!hidden)
	{
		GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, maxlen);
	}
	return StrContains(model, SKIN_GOLD_DIR, false) == 0;
}

/** Looks at the living player 1 and 10 seconds from now, once per class and map. */
static void SkinGolden_Watch(int client)
{
	int bit = 1 << Skin_ClassIndex(client);
	if ((g_iSkinGoldLogged[client] & bit) != 0)
	{
		return;
	}
	g_iSkinGoldLogged[client] |= bit;
	CreateTimer(1.0, Timer_SkinGoldWatch, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	CreateTimer(10.0, Timer_SkinGoldWatch, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_SkinGoldWatch(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsClientInGame(client))
	{
		return Plugin_Stop;
	}
	int cls = Skin_ClassIndex(client);
	if (!IsPlayerAlive(client) || g_eSkinMode[client] != SkinMode_Golden)
	{
		// Dead, disguised, cloaked or taken off meanwhile: the next time it goes on is looked at instead.
		g_iSkinGoldLogged[client] &= ~(1 << cls);
		return Plugin_Stop;
	}
	char model[PLATFORM_MAX_PATH], map[64];
	bool gold = SkinGolden_Shows(client, model, sizeof(model));
	GetCurrentMap(map, sizeof(map));
	int r, g, b, a;
	int wearable = EntRefToEntIndex(g_iSkinWearable[client]);
	bool worn = wearable > MaxClients && IsValidEntity(wearable);
	GetEntityRenderColor(worn ? wearable : client, r, g, b, a);
	if (gold)
	{
		LogMessage("Golden skin: living %s, %s on %s, shows %s (%s, colour %d %d %d).", IsFakeClient(client) ? "bot" : "player",
			g_sClassNames[cls], map, model, worn ? "merged on the hidden class model" : "custom model", r, g, b);
	}
	else
	{
		LogError("Golden skin: living %s, %s on %s, is NOT gold: shows \"%s\", skin wearable %s, class model render effect %d, statue model %s.",
			IsFakeClient(client) ? "bot" : "player", g_sClassNames[cls], map, model, worn ? "on" : "missing",
			GetEntProp(client, Prop_Send, "m_nRenderFX"), g_bSkinGoldReady[cls] ? "ready" : "not on this server");
	}
	return Plugin_Stop;
}

public Action Command_SkinGoldCheck(int args)
{
	int put = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || !SkinApply_Allowed(client) || SkinApply_SpyHides(client)
			|| g_eSkinMode[client] != SkinMode_None || SkinApply_ForeignModel(client))
		{
			continue;
		}
		g_iSkinGoldLogged[client] = 0;
		strcopy(g_sSkinLive[client], SKIN_VALUE_MAX, SKIN_GOLDEN);
		SkinApply_Put(client);
		CreateTimer(SKIN_GOLD_CHECK_SECONDS, Timer_SkinGoldCheckDie, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
		put++;
	}
	LogMessage("Golden skin check: on %d living bots for %.0f seconds.", put, SKIN_GOLD_CHECK_SECONDS);
	return Plugin_Handled;
}

/** End of the check: with nobody playing the bot dies too, to see its statue ragdoll. */
public Action Timer_SkinGoldCheckDie(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsClientInGame(client))
	{
		return Plugin_Stop;
	}
	bool empty = true;
	for (int other = 1; other <= MaxClients && empty; other++)
	{
		empty = !Cosmetics_IsHuman(other);
	}
	if (empty && IsPlayerAlive(client))
	{
		ForcePlayerSuicide(client);
		CreateTimer(1.0, Timer_SkinGoldCheckEnd, userid, TIMER_FLAG_NO_MAPCHANGE);
		return Plugin_Stop;
	}
	return Timer_SkinGoldCheckEnd(timer, userid);
}

public Action Timer_SkinGoldCheckEnd(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && IsClientInGame(client))
	{
		g_sSkinLive[client][0] = '\0';
		SkinApply_Remove(client);
	}
	return Plugin_Stop;
}
