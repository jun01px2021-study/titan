// titan-cosmetics: putting a skin on a live player and taking it off
// (titantf/titan#716, #109). A skin goes on the moment it is picked, on every
// spawn and resupply, and when a spy's disguise or cloak ends. It comes off
// the moment it is cleared. Nothing here changes the class (m_iClass) or
// respawns the player, so health, ammo, charge and buildings stay.
//
// Two ways to show a skin (Skin_BonesMatch, skin_data.sp):
//   - Bone merge: a skin built on the player's own class skeleton (that
//     class's robot, giant robot or plain model) is a wearable merged onto
//     the bones of the player's own class model. The class model stays
//     underneath, hidden, so animations and hitboxes are the class's own.
//   - Custom model: a skin with its own skeleton becomes the player's model
//     with class animations, plus the same wearable on top (the method used
//     before #716).
//
// Spy (#109): the hidden player model also hid the disguise, so a disguised
// spy with a skin was invisible. A disguised spy now shows the plain class
// model, so enemies see the disguise as in stock TF2, and the skin comes back
// when the disguise drops. While cloaked (not disguised) the skin wearable is
// taken off and the player stays hidden, so nothing shows through the cloak.
//
// Golden (#1346) is a bone merge too, of the class's statue model, with its
// own tint, death and log line: skin_golden.sp.
//
// Death: a bone merged skin becomes the custom model for the ragdoll, so the
// body looks like the skin; a Dead Ringer's fake death does the same, so it
// cannot be told apart. The next spawn starts clean.

#define SKIN_RENDERFX_HIDDEN 6
#define SKIN_WEARABLE_ITEM 30601

enum SkinMode
{
	SkinMode_None = 0,      // nothing of ours on the player
	SkinMode_BoneMerge,     // class model hidden, skin wearable on its bones
	SkinMode_CustomModel,   // skin as the custom model (+ wearable)
	SkinMode_Golden         // Golden (skin_golden.sp): statue model, gold statue ragdoll on death
}

SkinMode g_eSkinMode[MAXPLAYERS + 1];
int g_iSkinWearable[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
/** The skin model of this life ("Random" resolved once per spawn or pick). */
char g_sSkinLive[MAXPLAYERS + 1][SKIN_VALUE_MAX];

void SkinApply_Reset(int client)
{
	g_eSkinMode[client] = SkinMode_None;
	g_iSkinWearable[client] = INVALID_ENT_REFERENCE;
	g_sSkinLive[client][0] = '\0';
	SkinGolden_Reset(client);
}

/** Skins may show on this player now: alive, on a team, a mode with skins, not a BLU boss. */
bool SkinApply_Allowed(int client)
{
	if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2 || Cosmetics_NoSkinMode())
	{
		return false;
	}
	return !(Cosmetics_BossMode() && GetClientTeam(client) == view_as<int>(TFTeam_Blue));
}

bool SkinApply_Disguised(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_Disguised);
}

bool SkinApply_Cloaked(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_Cloaked) || TF2_IsPlayerInCondition(client, TFCond_DeadRingered)
		|| TF2_IsPlayerInCondition(client, TFCond_Stealthed);
}

/** A spy state that must not show the skin: disguised, cloaked or Halloween invisible. */
bool SkinApply_SpyHides(int client)
{
	return SkinApply_Disguised(client) || SkinApply_Cloaked(client);
}

/** The skin is on and visible right now. */
bool SkinApply_Showing(int client)
{
	return g_eSkinMode[client] != SkinMode_None && !SkinApply_SpyHides(client);
}

/** Another plugin's custom model is on the player (a legend robot, a Halloween model): leave it alone. */
bool SkinApply_ForeignModel(int client)
{
	char current[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", current, sizeof(current));
	if (current[0] == '\0')
	{
		return false;
	}
	if (g_eSkinMode[client] == SkinMode_Golden)
	{
		return !SkinGolden_WearsModel(client);
	}
	return !(g_eSkinMode[client] == SkinMode_CustomModel && StrEqual(current, g_sSkinLive[client], false));
}

/** Puts the skin on, or takes it off, to match the saved choice and the player's state. `reroll` picks "Random" anew. */
void SkinApply_Refresh(int client, bool reroll)
{
	if (!IsClientInGame(client))
	{
		return;
	}
	if (SkinApply_Allowed(client) && !SkinApply_Disguised(client) && SkinApply_Cloaked(client) && !reroll)
	{
		// Cloak only: keep the player hidden and take the wearable off.
		SkinApply_Conceal(client);
		return;
	}
	SkinApply_Remove(client);
	if (reroll)
	{
		SkinApply_Resolve(client);
	}
	if (g_sSkinLive[client][0] == '\0' || !SkinApply_Allowed(client) || SkinApply_Disguised(client))
	{
		return;
	}
	if (SkinApply_ForeignModel(client))
	{
		return;
	}
	SkinApply_Put(client);
	if (SkinApply_Cloaked(client))
	{
		SkinApply_Conceal(client);
	}
}

/** The model for this life: the saved skin of the current class, a fresh Random pick, or "". */
void SkinApply_Resolve(int client)
{
	char model[SKIN_VALUE_MAX];
	Skin_Current(client, model, sizeof(model));
	if (StrEqual(model, "Random") && !Skin_PickRandom(Skin_ClassIndex(client), model, sizeof(model)))
	{
		model[0] = '\0';
	}
	strcopy(g_sSkinLive[client], SKIN_VALUE_MAX, model);
}

void SkinApply_Put(int client)
{
	if (StrEqual(g_sSkinLive[client], SKIN_GOLDEN))
	{
		SkinGolden_Put(client);
		return;
	}
	char model[SKIN_VALUE_MAX];
	strcopy(model, sizeof(model), g_sSkinLive[client]);
	int index = PrecacheModel(model, true);
	if (index <= 0)
	{
		LogError("Skin model %s could not be precached; %N's body stays visible.", model, client);
		return;
	}
	bool merge = Skin_BonesMatch(model, Skin_ClassIndex(client));
	int wearable = SkinApply_GiveWearable(client, index);
	if (merge && wearable != -1)
	{
		g_eSkinMode[client] = SkinMode_BoneMerge;
	}
	else
	{
		// Own skeleton, or no wearable could be made: the skin becomes the player's model.
		SetVariantString(model);
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
		g_eSkinMode[client] = SkinMode_CustomModel;
	}
	if (wearable != -1)
	{
		g_iSkinWearable[client] = EntIndexToEntRef(wearable);
		// The body is hidden only once the wearable draws the skin in its place (#890).
		SetEntProp(client, Prop_Send, "m_nRenderFX", SKIN_RENDERFX_HIDDEN);
	}
}

/** Gives the skin wearable (merged onto the player's bones) showing `modelIndex`; -1 when it cannot. */
int SkinApply_GiveWearable(int client, int modelIndex)
{
	if (g_hSDKEquipWearable == null || !Titan_CanSpawnEntity())
	{
		return -1;
	}
	int wearable = -1;
	if (Cosmetics_HasTF2Items())
	{
		Handle item = TF2Items_CreateItem(OVERRIDE_ALL | FORCE_GENERATION);
		TF2Items_SetClassname(item, "tf_wearable");
		TF2Items_SetItemIndex(item, SKIN_WEARABLE_ITEM);
		TF2Items_SetQuality(item, 6);
		TF2Items_SetLevel(item, 1);
		wearable = TF2Items_GiveNamedItem(client, item);
		delete item;
	}
	else
	{
		// Without TF2Items: the same plain item the zombie skin builds (zombie.sp).
		wearable = CreateEntityByName("tf_wearable");
		if (wearable > MaxClients && IsValidEntity(wearable))
		{
			char netClass[64];
			GetEntityNetClass(wearable, netClass, sizeof(netClass));
			SetEntData(wearable, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), SKIN_WEARABLE_ITEM);
			SetEntData(wearable, FindSendPropInfo(netClass, "m_bInitialized"), 1);
			SetEntData(wearable, FindSendPropInfo(netClass, "m_iEntityQuality"), 6);
			SetEntData(wearable, FindSendPropInfo(netClass, "m_iEntityLevel"), 1);
			DispatchSpawn(wearable);
		}
	}
	if (wearable <= MaxClients || !IsValidEntity(wearable))
	{
		return -1;
	}
	SDKCall(g_hSDKEquipWearable, client, wearable);
	// Vision mode 0 (none); the client falls back to it in Pyro, Halloween and Romevision (#890).
	SetEntProp(wearable, Prop_Send, "m_nModelIndexOverrides", modelIndex, _, 0);
	SetEntProp(wearable, Prop_Send, "m_bValidatedAttachedEntity", 1);
	return wearable;
}

void SkinApply_KillWearable(int client)
{
	int wearable = EntRefToEntIndex(g_iSkinWearable[client]);
	g_iSkinWearable[client] = INVALID_ENT_REFERENCE;
	if (wearable <= MaxClients || !IsValidEntity(wearable))
	{
		return;
	}
	if (IsClientInGame(client) && GetEntPropEnt(wearable, Prop_Send, "m_hOwnerEntity") == client)
	{
		TF2_RemoveWearable(client, wearable);
	}
	else
	{
		RemoveEntity(wearable);
	}
}

/** Cloaked: the skin wearable comes off and the player model stays hidden, so the cloak hides everything. */
void SkinApply_Conceal(int client)
{
	if (g_eSkinMode[client] == SkinMode_None)
	{
		return;
	}
	if (g_eSkinMode[client] == SkinMode_Golden)
	{
		SkinApply_Remove(client);
		return;
	}
	SkinApply_KillWearable(client);
	SetEntProp(client, Prop_Send, "m_nRenderFX", SKIN_RENDERFX_HIDDEN);
}

/** Takes off everything this plugin put on: wearable, its own custom model, the hidden render. */
void SkinApply_Remove(int client)
{
	SkinApply_KillWearable(client);
	if (g_eSkinMode[client] == SkinMode_None)
	{
		return;
	}
	if (g_eSkinMode[client] == SkinMode_Golden)
	{
		SkinGolden_Remove(client);
		return;
	}
	if (g_eSkinMode[client] == SkinMode_CustomModel && !SkinApply_ForeignModel(client))
	{
		SetVariantString("");
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 0);
	}
	SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
	g_eSkinMode[client] = SkinMode_None;
}

/**
 * Death, or a Dead Ringer's fake one: the ragdoll is made from the player's
 * model, so a bone merged skin becomes the custom model now and the body
 * looks like the skin. A real death also clears the hidden render; the next
 * spawn takes everything off and puts it on again (Skin_OnInventory).
 */
void SkinApply_OnDeath(int client, bool feign)
{
	if (g_eSkinMode[client] == SkinMode_None)
	{
		return;
	}
	if (g_eSkinMode[client] == SkinMode_Golden)
	{
		SkinGolden_OnDeath(client, feign);
		return;
	}
	SkinApply_KillWearable(client);
	if (g_eSkinMode[client] == SkinMode_BoneMerge && !SkinApply_ForeignModel(client))
	{
		SetVariantString(g_sSkinLive[client]);
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
		g_eSkinMode[client] = SkinMode_CustomModel;
	}
	SetEntProp(client, Prop_Send, "m_nRenderFX", feign ? SKIN_RENDERFX_HIDDEN : 0);
}

/** Disguise, cloak and Halloween invisibility start or end. Not on a dead player: dying clears them, after the ragdoll got the skin. */
void SkinApply_OnCondition(int client, TFCond condition)
{
	if (!IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	if (condition == TFCond_Disguised || condition == TFCond_Cloaked || condition == TFCond_DeadRingered
		|| condition == TFCond_Stealthed)
	{
		SkinApply_Refresh(client, false);
	}
}
