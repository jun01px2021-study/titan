// titan-cosmetics: the prop skins, the resupply locker and the cactus (titantf/titan#367).
//
// A prop has no bones of a player and no animations, so it can be neither merged
// onto the class model nor be the player's model (skin_apply.sp). Two entities show it:
//   - the anchor: the usual skin wearable, not drawn. The game keeps a wearable with
//     these effects in the middle of its player, upright, turned as the feet are;
//   - the prop: the stock model, fixed to the anchor, not merged.
// The class model stays underneath, hidden, with its own hitboxes, animations, hats
// and weapon, so the player is hit where they always are and the weapon shows.
//
// Running, jumping: the prop goes along, upright. Crouching: it sinks a little.
// Taunting: it stands still, the hats and the weapon move. Disguised, cloaked:
// skin_apply.sp takes it off, as every skin. Ubercharged: the prop cannot show the
// uber, so the class's own body shows until it ends. Death: the class's own body
// falls, also for a Dead Ringer. First person: the player does not get their prop.
// The prop is tinted in the team colour, so it is no part of the map.

/** As high as a player, and never wider than this. */
#define SKINPROP_HEIGHT 83.0
#define SKINPROP_WIDTH 60.0
/** Half of the standing hull: from the feet up to the anchor. */
#define SKINPROP_MIDDLE 41.0
/** EF_BONEMERGE | EF_BONEMERGE_FASTCULL: puts the anchor in the player's middle. */
#define SKINPROP_ANCHOR_EFFECTS 0x81
/** EF_PARENT_ANIMATES: the prop moves in every frame its parent does. */
#define SKINPROP_EFFECTS 0x200
#define SKINPROP_IN_EYE 4 // OBS_MODE_IN_EYE

static int s_iProp[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
/** The size of the player the prop was made for. */
static float s_flSize[MAXPLAYERS + 1];

/** A skin of this file: a prop, not a character. */
bool SkinProp_Is(const char[] model)
{
	for (int i = 0; i < sizeof(g_sSkinProp); i++)
	{
		if (StrEqual(model, g_sSkinProp[i], false))
		{
			return true;
		}
	}
	return false;
}

/** Any condition that draws the player ubercharged. */
bool SkinProp_UberCondition(TFCond condition)
{
	return condition == TFCond_Ubercharged || condition == TFCond_UberchargedHidden
		|| condition == TFCond_UberchargedCanteen || condition == TFCond_UberchargedOnTakeDamage;
}

static bool SkinProp_Ubered(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_Ubercharged) || TF2_IsPlayerInCondition(client, TFCond_UberchargedHidden)
		|| TF2_IsPlayerInCondition(client, TFCond_UberchargedCanteen) || TF2_IsPlayerInCondition(client, TFCond_UberchargedOnTakeDamage);
}

/** An uber starts or ends on a player whose skin is a prop: off, or on again. */
void SkinProp_OnUber(int client)
{
	if (SkinProp_Is(g_sSkinLive[client]))
	{
		SkinApply_Refresh(client, false);
	}
}

/** Puts the prop on. When a part of it cannot be made, nothing is on and the class's body shows. */
void SkinProp_Put(int client, const char[] model, int index)
{
	if (SkinProp_Ubered(client))
	{
		return;
	}
	int anchor = SkinApply_GiveWearable(client, index);
	if (anchor == -1)
	{
		return;
	}
	SetEntityRenderMode(anchor, RENDER_NONE);
	SetEntProp(anchor, Prop_Send, "m_fEffects", GetEntProp(anchor, Prop_Send, "m_fEffects") | SKINPROP_ANCHOR_EFFECTS);
	int prop = SkinProp_Make(client, model, anchor);
	if (prop == -1)
	{
		TF2_RemoveWearable(client, anchor);
		return;
	}
	g_iSkinWearable[client] = EntIndexToEntRef(anchor);
	s_iProp[client] = EntIndexToEntRef(prop);
	g_eSkinMode[client] = SkinMode_Prop;
	SetEntProp(client, Prop_Send, "m_nRenderFX", SKIN_RENDERFX_HIDDEN);
}

/** The prop on its anchor; -1 when it cannot be made or its model has no size. */
static int SkinProp_Make(int client, const char[] model, int anchor)
{
	if (!Titan_CanSpawnEntity())
	{
		return -1;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return -1;
	}
	float pos[3], angles[3];
	GetClientAbsOrigin(client, pos);
	GetClientAbsAngles(client, angles);
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	SetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity", client);
	SetEntProp(prop, Prop_Send, "m_fEffects", SKINPROP_EFFECTS);
	TeleportEntity(prop, pos, angles, NULL_VECTOR);
	DispatchSpawn(prop);
	SetVariantString("!activator");
	AcceptEntityInput(prop, "SetParent", anchor, prop, 0);
	if (!SkinProp_Fit(client, prop))
	{
		LogError("Skin model %s has no size to fit on a player; %N's body stays visible.", model, client);
		RemoveEntity(prop);
		return -1;
	}
	if (GetClientTeam(client) == view_as<int>(TFTeam_Blue))
	{
		SetEntityRenderColor(prop, 130, 170, 255, 255);
	}
	else
	{
		SetEntityRenderColor(prop, 255, 140, 130, 255);
	}
	SDKHook(prop, SDKHook_SetTransmit, Hook_SkinProp);
	return prop;
}

/** Makes the prop as high as the player and stands it on their feet, from the size the model file gives. */
static bool SkinProp_Fit(int client, int prop)
{
	float mins[3], maxs[3], at[3], straight[3];
	GetEntPropVector(prop, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(prop, Prop_Send, "m_vecMaxs", maxs);
	float height = maxs[2] - mins[2];
	float width = maxs[0] - mins[0];
	if (maxs[1] - mins[1] > width)
	{
		width = maxs[1] - mins[1];
	}
	if (height < 1.0 || width < 1.0)
	{
		return false;
	}
	float scale = SKINPROP_HEIGHT / height;
	if (width * scale > SKINPROP_WIDTH)
	{
		scale = SKINPROP_WIDTH / width;
	}
	float size = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	s_flSize[client] = size;
	scale *= size;
	at[0] = -0.5 * (mins[0] + maxs[0]) * scale;
	at[1] = -0.5 * (mins[1] + maxs[1]) * scale;
	at[2] = -SKINPROP_MIDDLE * size - mins[2] * scale;
	SetEntPropFloat(prop, Prop_Send, "m_flModelScale", scale);
	// On an entity with a parent these two are the place on that parent.
	SetEntPropVector(prop, Prop_Send, "m_vecOrigin", at);
	SetEntPropVector(prop, Prop_Send, "m_angRotation", straight);
	return true;
}

/** From Timer_Disguise: a player who was made bigger or smaller (resize.sp) gets a prop of that size. */
void SkinProp_Check(int client)
{
	int prop = SkinProp_Entity(client);
	if (prop != -1 && GetEntPropFloat(client, Prop_Send, "m_flModelScale") != s_flSize[client])
	{
		SkinProp_Fit(client, prop);
	}
}

/** The prop on the player, -1 for none. */
int SkinProp_Entity(int client)
{
	int prop = EntRefToEntIndex(s_iProp[client]);
	return prop > MaxClients && IsValidEntity(prop) ? prop : -1;
}

/** Takes the prop away; its anchor is the skin wearable, which SkinApply_KillWearable takes off. */
void SkinProp_Kill(int client)
{
	int prop = SkinProp_Entity(client);
	s_iProp[client] = INVALID_ENT_REFERENCE;
	if (prop != -1)
	{
		RemoveEntity(prop);
	}
}

/** Everyone gets it, but nobody who looks out of the player's own eyes: it would be in their view. */
public Action Hook_SkinProp(int entity, int viewer)
{
	Effects_SetFlags(entity);
	int client = GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity");
	if (viewer < 1 || viewer > MaxClients || client < 1 || client > MaxClients || !IsClientInGame(client) || !IsClientInGame(viewer))
	{
		return Plugin_Handled;
	}
	if (viewer == client)
	{
		return TF2_IsPlayerInCondition(client, TFCond_Taunting) || GetEntProp(client, Prop_Send, "m_nForceTauntCam") != 0
			? Plugin_Continue : Plugin_Handled;
	}
	if (!IsPlayerAlive(viewer) && GetEntPropEnt(viewer, Prop_Send, "m_hObserverTarget") == client
		&& GetEntProp(viewer, Prop_Send, "m_iObserverMode") == SKINPROP_IN_EYE)
	{
		return Plugin_Handled;
	}
	return Plugin_Continue;
}

/** The prop or its anchor goes, whoever took it: the class's body shows in the same tick, never nothing. */
void SkinProp_OnDestroyed(int entity)
{
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_eSkinMode[client] != SkinMode_Prop || (s_iProp[client] != ref && g_iSkinWearable[client] != ref))
		{
			continue;
		}
		if (s_iProp[client] == ref)
		{
			s_iProp[client] = INVALID_ENT_REFERENCE;
		}
		SkinProp_Kill(client);
		if (IsClientInGame(client) && IsPlayerAlive(client))
		{
			SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
		}
	}
}

/** The plugin goes: without its hook the prop would stand in the player's own view. */
void SkinProp_OnPluginEnd(int client)
{
	if (g_eSkinMode[client] == SkinMode_Prop && IsClientInGame(client))
	{
		SkinApply_Remove(client);
	}
}
