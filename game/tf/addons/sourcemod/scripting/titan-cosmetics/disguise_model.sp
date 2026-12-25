// titan-cosmetics: the robot, boss, Civilian, Yeti and other body skins on a
// disguised Spy (#1841). Golden and Ice are in disguise_skin.sp.
//
// Such a skin has another shape, so the plain body under it must not be drawn,
// and that is one switch for every viewer. It made disguised Spies invisible
// before (#109, #556). So two bodies come first, and only when both are there is
// the plain one hidden:
//   - for the enemies, the skin as a disguise wearable on the Spy's bones, the
//     way the real player wears it;
//   - for everyone else, the Spy with the paper mask, a prop on the same bones.
// When one of the two is missing, cannot be made or goes away, the plain body
// shows at once: the disguise looks like stock TF2 then, never like nothing.
// An enemy whose game does not have the skin's files gets the class model (skin_viewers.sp).
//
// Not copied: a skin with its own skeleton on this class (the player's own model
// changes for it, and a disguise has none), and any skin of a target who plays
// Spy (the game draws nothing worn on a disguise as one of the viewer's Spies).

/** models/player/spy.mdl: body group spyMask, and the first of its 9 x 2 mask skins. */
#define DISGUISE_SPY_MODEL  "models/player/spy.mdl"
#define DISGUISE_SPY_MASK   1
#define DISGUISE_MASK_SKINS 4
/** EF_BONEMERGE | EF_NOSHADOW | EF_PARENT_ANIMATES */
#define DISGUISE_PROP_MERGE 0x211

#include "titan-cosmetics/skin_viewers.sp"

/** The model the disguise copied, "" is none; kept until it ends, also when the target dies or leaves. */
static char s_sModel[MAXPLAYERS + 1][SKIN_VALUE_MAX];
static int s_iForEnemies[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iForFriends[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
/** The plain body is hidden by this file now. */
static bool s_bHidden[MAXPLAYERS + 1];

/** The disguise is on, or its target lives and may have changed. */
void DisguiseModel_Copy(int spy, int target, bool first)
{
	char model[SKIN_VALUE_MAX];
	DisguiseModel_Of(spy, target, model, sizeof(model));
	if (!StrEqual(model, s_sModel[spy], false))
	{
		DisguiseModel_Hide(spy);
		strcopy(s_sModel[spy], sizeof(s_sModel[]), model);
	}
	DisguiseModel_Draw(spy);
	if (first && model[0] != '\0')
	{
		LogMessage("Disguise: %N copies the skin of %N for the enemy team: %s, %s", spy, target, model,
			DisguiseModel_Ready(spy) ? "on" : Titan_ShowsDisguise(spy) ? "NOT on" : "after the cloak");
	}
}

/** The model that `target` wears merged on the bones of the disguise's class, or "". */
static void DisguiseModel_Of(int spy, int target, char[] model, int size)
{
	model[0] = '\0';
	int cls = GetEntProp(spy, Prop_Send, "m_nDisguiseClass");
	if (cls < 1 || cls >= sizeof(g_sClassFile) || cls == view_as<int>(TFClass_Spy) || cls != Skin_ClassIndex(target) || Cosmetics_NoSkinMode())
	{
		return;
	}
	if (g_sSkinLive[target][0] == '\0' || Skin_Statue(g_sSkinLive[target]) != -1 || !Skin_BonesMatch(g_sSkinLive[target], cls))
	{
		return;
	}
	// A living target who shows nothing now, not hidden: another plugin's model is on them, or skins are off for them.
	if (IsPlayerAlive(target) && !Titan_IsHidden(target) && g_eSkinMode[target] == SkinMode_None)
	{
		return;
	}
	char plain[PLATFORM_MAX_PATH];
	FormatEx(plain, sizeof(plain), "models/player/%s.mdl", g_sClassFile[cls]);
	if (!StrEqual(g_sSkinLive[target], plain, false))
	{
		strcopy(model, size, g_sSkinLive[target]);
	}
}

/** The disguise ends: nothing of the copied skin stays. */
void DisguiseModel_End(int spy)
{
	DisguiseModel_Hide(spy);
	s_sModel[spy][0] = '\0';
}

/** The plain body shows again, first, and then both of ours go. */
void DisguiseModel_Hide(int spy)
{
	DisguiseModel_ShowPlain(spy);
	int enemies = EntRefToEntIndex(s_iForEnemies[spy]), friends = EntRefToEntIndex(s_iForFriends[spy]);
	s_iForEnemies[spy] = INVALID_ENT_REFERENCE;
	s_iForFriends[spy] = INVALID_ENT_REFERENCE;
	if (friends > MaxClients && IsValidEntity(friends))
	{
		RemoveEntity(friends);
	}
	if (enemies <= MaxClients || !IsValidEntity(enemies))
	{
		return;
	}
	SkinViewers_OnGone(spy, enemies);
	if (IsClientInGame(spy) && GetEntPropEnt(enemies, Prop_Send, "m_hOwnerEntity") == spy)
	{
		TF2_RemoveWearable(spy, enemies);
	}
	else
	{
		RemoveEntity(enemies);
	}
}

static void DisguiseModel_ShowPlain(int spy)
{
	if (!s_bHidden[spy])
	{
		return;
	}
	s_bHidden[spy] = false;
	// With a skin of their own on, skin_apply.sp says what is hidden.
	// On a dead player the engine has its own mark there, which stays (ragdolls.sp).
	if (IsClientInGame(spy) && g_eSkinMode[spy] == SkinMode_None && GetEntProp(spy, Prop_Send, "m_nRenderFX") == SKIN_RENDERFX_HIDDEN)
	{
		SetEntProp(spy, Prop_Send, "m_nRenderFX", 0);
	}
}

/**
 * The disguise shows, and TF2 draws what is worn on it: no other model, ghost or dispenser on the Spy. In the
 * normal render mode only: a client fades a hidden body, and in another mode it would stay faded when shown again.
 */
static bool DisguiseModel_Can(int spy)
{
	return s_sModel[spy][0] != '\0' && Titan_ShowsDisguise(spy) && g_eSkinMode[spy] == SkinMode_None && GetClientTeam(spy) >= 2
		&& GetEntityRenderMode(spy) == RENDER_NORMAL
		&& !TF2_IsPlayerInCondition(spy, TFCond_HalloweenGhostMode) && !TF2_IsPlayerInCondition(spy, TFCond_DisguisedAsDispenser)
		&& TF2_GetPlayerClass(spy) == TFClass_Spy && !SkinApply_ForeignModel(spy);
}

static bool DisguiseModel_Ready(int spy)
{
	return EntRefToEntIndex(s_iForEnemies[spy]) > MaxClients && EntRefToEntIndex(s_iForFriends[spy]) > MaxClients;
}

/** `entity` is the skin that the enemies of `spy` see: not a stray item (disguise_skin.sp). */
bool DisguiseModel_Is(int spy, int entity)
{
	return EntRefToEntIndex(s_iForEnemies[spy]) == entity;
}

/** The skin that the enemies of `spy` see, -1 for none. */
int DisguiseModel_Skin(int spy)
{
	return EntRefToEntIndex(s_iForEnemies[spy]);
}

/** The disguise may show now: what is missing goes on, the rest stays as it is. */
void DisguiseModel_Draw(int spy)
{
	if (!DisguiseModel_Can(spy))
	{
		DisguiseModel_Hide(spy);
		return;
	}
	if (DisguiseModel_Ready(spy))
	{
		DisguiseModel_Cover(spy);
		return;
	}
	DisguiseModel_Hide(spy);
	int enemies = SkinApply_GiveWearable(spy, PrecacheModel(s_sModel[spy], true));
	if (enemies == -1)
	{
		return;
	}
	SkinCopy_Disguise(enemies);
	SetEntProp(enemies, Prop_Send, "m_iTeamNum", GetEntProp(spy, Prop_Send, "m_nDisguiseTeam"));
	s_iForEnemies[spy] = EntIndexToEntRef(enemies);
	int friends = DisguiseModel_Friends(spy);
	if (friends == -1)
	{
		DisguiseModel_Hide(spy);
		return;
	}
	s_iForFriends[spy] = EntIndexToEntRef(friends);
	SkinViewers_Check(spy);
	// One frame later: the players have both bodies before the plain one goes.
	RequestFrame(Frame_DisguiseModel, GetClientUserId(spy));
}

public void Frame_DisguiseModel(int userid)
{
	int spy = GetClientOfUserId(userid);
	if (spy > 0 && IsClientInGame(spy) && DisguiseModel_Can(spy) && DisguiseModel_Ready(spy))
	{
		DisguiseModel_Cover(spy);
	}
}

/** Both bodies are there: the plain one is hidden. The mask is the one TF2 would draw, none on an ubercharged Spy. */
static void DisguiseModel_Cover(int spy)
{
	int skin = GetClientTeam(spy) == view_as<int>(TFTeam_Blue) ? 1 : 0;
	skin += TF2_IsPlayerInCondition(spy, TFCond_Ubercharged) ? 2
		: DISGUISE_MASK_SKINS + (GetEntProp(spy, Prop_Send, "m_nDisguiseClass") - 1) * 2;
	SetEntProp(EntRefToEntIndex(s_iForFriends[spy]), Prop_Send, "m_nSkin", skin);
	SetEntProp(spy, Prop_Send, "m_nRenderFX", SKIN_RENDERFX_HIDDEN);
	s_bHidden[spy] = true;
}

/** The Spy as their own team knows them, on the bones of the hidden body; -1 when it cannot be made now. */
static int DisguiseModel_Friends(int spy)
{
	if (!Titan_CanSpawnEntity() || PrecacheModel(DISGUISE_SPY_MODEL, true) <= 0)
	{
		return -1;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return -1;
	}
	float pos[3];
	GetClientAbsOrigin(spy, pos);
	DispatchKeyValue(prop, "model", DISGUISE_SPY_MODEL);
	DispatchKeyValue(prop, "solid", "0");
	SetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity", spy);
	SetEntProp(prop, Prop_Send, "m_fEffects", DISGUISE_PROP_MERGE);
	TeleportEntity(prop, pos, NULL_VECTOR, NULL_VECTOR);
	DispatchSpawn(prop);
	SetVariantString("!activator");
	AcceptEntityInput(prop, "SetParent", spy, prop, 0);
	SetEntProp(prop, Prop_Send, "m_nBody", DISGUISE_SPY_MASK);
	SDKHook(prop, SDKHook_SetTransmit, Hook_DisguiseFriends);
	return prop;
}

/** Everyone but the enemies gets it, and nobody who looks out of the Spy's own eyes: it would be in their view. */
public Action Hook_DisguiseFriends(int entity, int viewer)
{
	Effects_SetFlags(entity);
	int spy = GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity");
	if (viewer < 1 || viewer > MaxClients || spy < 1 || spy > MaxClients || !IsClientInGame(spy) || !IsClientInGame(viewer))
	{
		return Plugin_Handled;
	}
	if (!Titan_SeesFromOutside(viewer, spy))
	{
		return Plugin_Handled;
	}
	return Titan_SeesDisguise(GetClientTeam(spy), GetClientTeam(viewer)) ? Plugin_Handled : Plugin_Continue;
}

/** One of the two bodies goes, whoever took it: the plain one shows in the same tick. */
void DisguiseModel_OnDestroyed(int entity)
{
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	for (int spy = 1; spy <= MaxClients; spy++)
	{
		if (s_bHidden[spy] && (s_iForEnemies[spy] == ref || s_iForFriends[spy] == ref))
		{
			DisguiseModel_ShowPlain(spy);
		}
	}
}

/**
 * The net under every skin, from Timer_Disguise, for each player: a living player whose body is hidden has something
 * over it, or the body shows again. Whatever forgot it, a dance once did (#2075): nobody sees such a player, and they
 * can shoot.
 */
void DisguiseModel_Check(int client)
{
	if (s_bHidden[client] || !Cosmetics_IsHuman(client) || !IsPlayerAlive(client)
		|| GetEntProp(client, Prop_Send, "m_nRenderFX") != SKIN_RENDERFX_HIDDEN)
	{
		return;
	}
	SkinMode mode = g_eSkinMode[client];
	if (mode == SkinMode_None)
	{
		if (DisguiseModel_Covered(client))
		{
			return;
		}
		SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
	}
	else if (Titan_IsHidden(client) || EntRefToEntIndex(g_iSkinWearable[client]) > MaxClients)
	{
		return;
	}
	else
	{
		SkinApply_Refresh(client, false);
	}
	LogMessage("Skins: a player's body was hidden with nothing over it (class %d, skin mode %d): shown again.", Skin_ClassIndex(client), mode);
}

/** Another plugin put a model over the body: a tank (titan-tanks), or a wearable with another model than its item's. */
static bool DisguiseModel_Covered(int client)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "prop_dynamic*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client)
		{
			char model[PLATFORM_MAX_PATH];
			GetEntPropString(entity, Prop_Data, "m_ModelName", model, sizeof(model));
			if (StrContains(model, "models/bots/", false) == 0)
			{
				return true;
			}
		}
	}
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client && HasEntProp(entity, Prop_Send, "m_nModelIndexOverrides"))
		{
			int shown = GetEntProp(entity, Prop_Send, "m_nModelIndexOverrides", _, 0);
			if (shown > 0 && shown != GetEntProp(entity, Prop_Send, "m_nModelIndex"))
			{
				return true;
			}
		}
	}
	return false;
}
