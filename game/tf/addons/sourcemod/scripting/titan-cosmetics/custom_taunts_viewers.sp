// titan-cosmetics: a custom taunt for a player whose game does not have our files (titantf/titan#1907).
//
// The dancer's own model is the taunt's (custom_taunts_dance.sp). A game that does not fetch files from servers
// (cl_allowdownload 0, or cl_downloadfilter mapsonly or none) has no such model and would show an error sign or
// nobody. So every player is asked for both settings when they join, as the files come only then:
// Titan Launcher's Titan Core pack has the files too, whatever those settings are (skin_viewers.sp asks for it).
//   - a dancer without the files gets the game's own Kazotsky Kick (CustomTaunts_Try);
//   - for a viewer without them the dancer and all they wear is not sent, and a stand-in is: the class's stock body
//     with the same hats, doing the Kazotsky Kick on the same spot. Everyone else sees the dancer, not the stand-in.
// No stand-in can be made: everyone sees the Kazotsky Kick. The server can't know that a download itself failed.

#define CT_DOWNLOADS (1 << 0) // cl_allowdownload is on
#define CT_MODELS    (1 << 1) // cl_downloadfilter takes models
#define CT_FETCHES   (CT_DOWNLOADS | CT_MODELS)
#define CT_ANSWERS   2
#define CT_STAND_SEQUENCE "taunt_russian"
#define CT_STAND_HATS 10
/** EF_BONEMERGE | EF_PARENT_ANIMATES */
#define CT_STAND_MERGE 0x201
#define CT_STAND_FOLLOW 0.1

static int s_iFiles[MAXPLAYERS + 1];
static int s_iAnswers[MAXPLAYERS + 1];
/** The player's launcher put the files there. */
static bool s_bCore[MAXPLAYERS + 1];
static int s_iStand[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iHats[MAXPLAYERS + 1][CT_STAND_HATS];
static int s_iHatCount[MAXPLAYERS + 1];
/** Entity -> the dancer it is, or is worn by; 0 for all others. */
static int s_iPartOf[TITAN_ENTITY_SLOTS];
static Handle s_hFollow;

/** The player joined: which files their game fetches. Bots and SourceTV look at nothing. */
void TauntViewers_Ask(int client)
{
	TauntViewers_Forget(client);
	if (IsFakeClient(client))
	{
		TauntViewers_Set(client, true);
		return;
	}
	QueryClientConVar(client, "cl_allowdownload", TauntViewers_OnAnswer);
	QueryClientConVar(client, "cl_downloadfilter", TauntViewers_OnAnswer);
}

/** Known without asking: bots, and game/tests/custom-taunts-test.sp. */
void TauntViewers_Set(int client, bool files)
{
	s_iFiles[client] = files ? CT_FETCHES : 0;
	s_iAnswers[client] = CT_ANSWERS;
}

public void TauntViewers_OnAnswer(QueryCookie cookie, int client, ConVarQueryResult result, const char[] cvarName, const char[] cvarValue)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return;
	}
	s_iAnswers[client]++;
	if (result == ConVarQuery_Okay)
	{
		if (StrEqual(cvarName, "cl_allowdownload", false))
		{
			s_iFiles[client] |= StrEqual(cvarValue, "0") ? 0 : CT_DOWNLOADS;
		}
		else if (StrEqual(cvarValue, "all", false) || StrEqual(cvarValue, "nosounds", false))
		{
			s_iFiles[client] |= CT_MODELS;
		}
	}
	if (TauntViewers_Lacks(client))
	{
		TauntDance_CoverAll();
	}
}

/** The player's game has our files; false until it answered. */
bool TauntViewers_Has(int client)
{
	return s_bCore[client] || s_iFiles[client] == CT_FETCHES;
}

/** The files are there without a download: a launcher put them there, or it is a bot, who looks at nothing. */
stock bool TauntViewers_HasCore(int client)
{
	return s_bCore[client] || IsFakeClient(client);
}

/** The player's game said that it does not fetch them, and no launcher put them there. */
bool TauntViewers_Lacks(int client)
{
	return s_iAnswers[client] >= CT_ANSWERS && !TauntViewers_Has(client);
}

/** Asked again and again (skin_viewers.sp): the launcher's pack may be updated, or outdated, while the player is here. */
stock void TauntViewers_SetCore(int client, bool core)
{
	if (s_bCore[client] == core)
	{
		return;
	}
	s_bCore[client] = core;
	if (TauntViewers_Lacks(client))
	{
		TauntDance_CoverAll();
	}
}

void TauntViewers_Forget(int client)
{
	s_iFiles[client] = 0;
	s_iAnswers[client] = 0;
	s_bCore[client] = false;
}

/** This viewer gets the stand-in of this dancer, and nothing of the dancer. */
bool TauntStand_For(int client, int viewer)
{
	return viewer > 0 && viewer <= MaxClients && viewer != client && s_iStand[client] != INVALID_ENT_REFERENCE && TauntViewers_Lacks(viewer);
}

/** Makes the dancer's stand-in when a player here needs one; false when it is needed and can't be made. */
bool TauntStand_Cover(int client)
{
	bool needed = false;
	for (int viewer = 1; viewer <= MaxClients && !needed; viewer++)
	{
		needed = viewer != client && IsClientInGame(viewer) && TauntViewers_Lacks(viewer);
	}
	if (!needed || EntRefToEntIndex(s_iStand[client]) > MaxClients)
	{
		return true;
	}
	TauntStand_Remove(client);
	char model[PLATFORM_MAX_PATH] = "models/player/demo.mdl";
	TFClassType class = TF2_GetPlayerClass(client);
	if (class != TFClass_DemoMan)
	{
		FormatEx(model, sizeof(model), "models/player/%s.mdl", g_sClassKeys[class]);
	}
	int stand = TauntStand_Prop(client, model, 0);
	if (stand == -1)
	{
		return false;
	}
	s_iStand[client] = EntIndexToEntRef(stand);
	SetEntProp(stand, Prop_Send, "m_nBody", GetEntProp(client, Prop_Send, "m_nBody"));
	SetEntPropFloat(stand, Prop_Send, "m_flModelScale", GetEntPropFloat(client, Prop_Send, "m_flModelScale"));
	TauntStand_Dress(client, stand);
	TauntStand_HidePart(client, client);
	TauntStand_HideWorn(client, client, 0);
	if (s_hFollow == null)
	{
		s_hFollow = CreateTimer(CT_STAND_FOLLOW, Timer_TauntStands, _, TIMER_REPEAT);
	}
	return true;
}

/** A prop with a stock model where the dancer is, or merged onto `parent`; -1 when it can't be made. */
static int TauntStand_Prop(int client, const char[] model, int parent)
{
	if (!Titan_CanSpawnEntity() || PrecacheModel(model, true) <= 0)
	{
		return -1;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return -1;
	}
	float pos[3], angles[3];
	TauntStand_Place(client, pos, angles);
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	if (parent == 0)
	{
		DispatchKeyValue(prop, "DefaultAnim", CT_STAND_SEQUENCE);
	}
	else
	{
		SetEntProp(prop, Prop_Send, "m_fEffects", CT_STAND_MERGE);
	}
	SetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity", client);
	TeleportEntity(prop, pos, angles, NULL_VECTOR);
	DispatchSpawn(prop);
	SetEntProp(prop, Prop_Send, "m_nSkin", GetClientTeam(client) == view_as<int>(TFTeam_Blue) ? 1 : 0);
	if (parent != 0)
	{
		SetVariantString("!activator");
		AcceptEntityInput(prop, "SetParent", parent, prop, 0);
	}
	SDKHook(prop, SDKHook_SetTransmit, Hook_TauntStand);
	return prop;
}

/** The player's own TF2 hats. What shows another model than its item (a skin, a gold hat) is one of our files. */
static void TauntStand_Dress(int client, int stand)
{
	char model[PLATFORM_MAX_PATH];
	int table = FindStringTable("modelprecache");
	int worn = -1;
	while (s_iHatCount[client] < CT_STAND_HATS && (worn = FindEntityByClassname(worn, "tf_wearable")) != -1)
	{
		int index = GetEntProp(worn, Prop_Send, "m_nModelIndex");
		int shown = GetEntProp(worn, Prop_Send, "m_nModelIndexOverrides", _, 0);
		if (GetEntPropEnt(worn, Prop_Send, "m_hOwnerEntity") != client || (shown > 0 && shown != index)
			|| index <= 0 || index >= GetStringTableNumStrings(table))
		{
			continue;
		}
		ReadStringTable(table, index, model, sizeof(model));
		int hat = StrContains(model, ".mdl", false) == -1 ? -1 : TauntStand_Prop(client, model, stand);
		if (hat != -1)
		{
			s_iHats[client][s_iHatCount[client]++] = EntIndexToEntRef(hat);
		}
	}
}

static void TauntStand_Place(int client, float pos[3], float angles[3])
{
	GetClientAbsOrigin(client, pos);
	angles[0] = 0.0;
	angles[1] = GetEntPropFloat(client, Prop_Send, "m_flTauntYaw");
	angles[2] = 0.0;
}

/** From now on this entity is not sent to viewers who get the stand-in. */
static void TauntStand_HidePart(int client, int entity)
{
	if (entity > MaxClients)
	{
		Effects_SetFlags(entity);
	}
	s_iPartOf[entity] = client;
	SDKUnhook(entity, SDKHook_SetTransmit, Hook_TauntDancer);
	SDKHook(entity, SDKHook_SetTransmit, Hook_TauntDancer);
}

/** All that hangs on the dancer: hats, skin, weapons, effects. A viewer without the dancer would see it float. */
static void TauntStand_HideWorn(int client, int parent, int depth)
{
	int child = GetEntPropEnt(parent, Prop_Data, "m_hMoveChild");
	while (child > MaxClients && child < TITAN_ENTITY_SLOTS)
	{
		TauntStand_HidePart(client, child);
		if (depth < 3)
		{
			TauntStand_HideWorn(client, child, depth + 1);
		}
		child = GetEntPropEnt(child, Prop_Data, "m_hMovePeer");
	}
}

public Action Hook_TauntDancer(int entity, int viewer)
{
	int client = entity > 0 && entity < TITAN_ENTITY_SLOTS ? s_iPartOf[entity] : 0;
	if (client == 0 || !TauntStand_For(client, viewer))
	{
		return Plugin_Continue;
	}
	if (entity > MaxClients)
	{
		Effects_SetFlags(entity);
	}
	return Plugin_Handled;
}

public Action Hook_TauntStand(int entity, int viewer)
{
	Effects_SetFlags(entity);
	int client = GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity");
	return client > 0 && client <= MaxClients && TauntStand_For(client, viewer) ? Plugin_Continue : Plugin_Handled;
}

/**
 * A dancer who is pushed or carried takes the stand-in along. One that is gone is made again. SourceMod tells of the
 * end of a taunt only while the dancer is sent to somebody, and the stand-in's viewers do not get them: looked at here.
 */
public Action Timer_TauntStands(Handle timer)
{
	bool any = false;
	float pos[3], angles[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_iStand[client] == INVALID_ENT_REFERENCE || !IsClientInGame(client))
		{
			continue;
		}
		if (!TF2_IsPlayerInCondition(client, TFCond_Taunting))
		{
			TauntDance_Stop(client, true);
			continue;
		}
		any = true;
		int stand = EntRefToEntIndex(s_iStand[client]);
		if (stand > MaxClients)
		{
			TauntStand_Place(client, pos, angles);
			TeleportEntity(stand, pos, angles, NULL_VECTOR);
		}
		else
		{
			TauntDance_CoverAll();
		}
	}
	if (any)
	{
		return Plugin_Continue;
	}
	s_hFollow = null;
	return Plugin_Stop;
}

/** The dance ended: the dancer is sent to everyone again. */
void TauntStand_Remove(int client)
{
	if (s_iStand[client] == INVALID_ENT_REFERENCE)
	{
		return;
	}
	for (int entity = 1; entity < TITAN_ENTITY_SLOTS; entity++)
	{
		if (s_iPartOf[entity] == client)
		{
			s_iPartOf[entity] = 0;
			if (IsValidEntity(entity))
			{
				SDKUnhook(entity, SDKHook_SetTransmit, Hook_TauntDancer);
			}
		}
	}
	for (int i = 0; i < s_iHatCount[client]; i++)
	{
		TauntStand_Kill(s_iHats[client][i]);
	}
	s_iHatCount[client] = 0;
	TauntStand_Kill(s_iStand[client]);
	s_iStand[client] = INVALID_ENT_REFERENCE;
}

static void TauntStand_Kill(int ref)
{
	int prop = EntRefToEntIndex(ref);
	if (prop > MaxClients && IsValidEntity(prop))
	{
		RemoveEntity(prop);
	}
}

/** For game/tests/custom-taunts-test.sp: the stand-in, -1 for none. */
stock int TauntStand_Entity(int client)
{
	return EntRefToEntIndex(s_iStand[client]);
}
