// titan-tanks: how a tank looks. Four entities, and this file is the only owner of them: Look_Make makes all or none,
// Look_Remove removes all.
//   - the anchor: a small stock prop that is not drawn. With these effects every player's PC keeps it in the middle of
//     its player, upright, turned as the feet are (the same way as the prop skins, titan-cosmetics/skin_prop.sp);
//   - the body: TF2's MvM Tank, smaller, fixed to the anchor;
//   - its two tracks, held to the bones of the body (as titan-missions/sidequest-tank-rules.sp does).
// The class's own body stays underneath, not drawn, with its hitboxes: a tank is hit where its player is.

#define LOOK_ANCHOR "models/items/ammopack_small.mdl"
#define LOOK_BODY "models/bots/boss_bot/boss_tank.mdl"
#define LOOK_TRACK_L "models/bots/boss_bot/tank_track_L.mdl"
#define LOOK_TRACK_R "models/bots/boss_bot/tank_track_R.mdl"
#define LOOK_ANCHOR_EFFECTS 0x81 // EF_BONEMERGE | EF_BONEMERGE_FASTCULL
#define LOOK_BODY_EFFECTS 0x200  // EF_PARENT_ANIMATES
#define LOOK_TRACK_EFFECTS 0x201 // EF_BONEMERGE | EF_PARENT_ANIMATES
#define LOOK_HIDDEN_FX 6         // m_nRenderFX that hides a player model and keeps its hitboxes
#define LOOK_HIDDEN_MAX 24       // hats, action items and the melee weapon of one player

// The entities of one tank, parents before children.
#define LOOK_PART_ANCHOR 0
#define LOOK_PART_BODY 1
#define LOOK_PART_TRACK_L 2
#define LOOK_PART_TRACK_R 3
#define LOOK_PARTS 4

static int s_iPart[MAXPLAYERS + 1][LOOK_PARTS];
static bool s_bMade[MAXPLAYERS + 1];
static int s_iFxBefore[MAXPLAYERS + 1];
static int s_iHidden[MAXPLAYERS + 1][LOOK_HIDDEN_MAX];
static int s_iHiddenMode[MAXPLAYERS + 1][LOOK_HIDDEN_MAX];
static int s_iHiddenCount[MAXPLAYERS + 1];

void Look_Precache()
{
	PrecacheModel(LOOK_ANCHOR, true);
	PrecacheModel(LOOK_BODY, true);
	PrecacheModel(LOOK_TRACK_L, true);
	PrecacheModel(LOOK_TRACK_R, true);
}

/** Puts the tank around the player. When a part cannot be made nothing is on and his class shows; it is tried again. */
void Look_Make(int client)
{
	Look_Remove(client);
	if (!Titan_EntityRoom(TITAN_ENTITY_RESERVE + LOOK_PARTS))
	{
		return;
	}
	s_bMade[client] = true;
	if (!Look_Build(client))
	{
		Look_Remove(client);
		return;
	}
	s_iFxBefore[client] = GetEntProp(client, Prop_Send, "m_nRenderFX");
	if (s_iFxBefore[client] == LOOK_HIDDEN_FX)
	{
		s_iFxBefore[client] = 0; // a skin hid the class; it hides it again itself
	}
	SetEntProp(client, Prop_Send, "m_nRenderFX", LOOK_HIDDEN_FX);
}

static bool Look_Build(int client)
{
	for (int part = 0; part < LOOK_PARTS; part++)
	{
		s_iPart[client][part] = INVALID_ENT_REFERENCE;
	}
	int anchor = Look_Prop(client, LOOK_PART_ANCHOR, LOOK_ANCHOR);
	if (anchor == -1)
	{
		return false;
	}
	float zero[3], middle[3], mins[3], maxs[3], at[3];
	middle[2] = RULES_BODY_MIDDLE;
	SetEntityRenderMode(anchor, RENDER_NONE);
	SetVariantString("!activator");
	AcceptEntityInput(anchor, "SetParent", client, anchor, 0);
	SetEntityMoveType(anchor, MOVETYPE_NONE);
	SetEntProp(anchor, Prop_Send, "m_fEffects", GetEntProp(anchor, Prop_Send, "m_fEffects") | LOOK_ANCHOR_EFFECTS);
	TeleportEntity(anchor, middle, zero, NULL_VECTOR);

	int body = Look_Prop(client, LOOK_PART_BODY, LOOK_BODY);
	if (body == -1)
	{
		return false;
	}
	GetEntPropVector(body, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(body, Prop_Send, "m_vecMaxs", maxs);
	if (!Rules_PlaceBody(mins, maxs, TANKS_SCALE, at))
	{
		return false;
	}
	SetEntPropFloat(body, Prop_Send, "m_flModelScale", TANKS_SCALE);
	SetEntProp(body, Prop_Send, "m_fEffects", GetEntProp(body, Prop_Send, "m_fEffects") | LOOK_BODY_EFFECTS);
	SetVariantString("!activator");
	AcceptEntityInput(body, "SetParent", anchor, body, 0);
	// On an entity with a parent these two are the place on that parent.
	SetEntPropVector(body, Prop_Send, "m_vecOrigin", at);
	SetEntPropVector(body, Prop_Send, "m_angRotation", zero);
	return Look_Track(client, body, LOOK_PART_TRACK_L, LOOK_TRACK_L) && Look_Track(client, body, LOOK_PART_TRACK_R, LOOK_TRACK_R);
}

static bool Look_Track(int client, int body, int part, const char[] model)
{
	int track = Look_Prop(client, part, model);
	if (track == -1)
	{
		return false;
	}
	float zero[3];
	SetVariantString("!activator");
	AcceptEntityInput(track, "SetParent", body, track, 0);
	SetEntityMoveType(track, MOVETYPE_NONE);
	SetEntProp(track, Prop_Send, "m_fEffects", GetEntProp(track, Prop_Send, "m_fEffects") | LOOK_TRACK_EFFECTS);
	TeleportEntity(track, zero, zero, NULL_VECTOR);
	SetVariantString("forward");
	AcceptEntityInput(track, "SetAnimation");
	SetEntPropFloat(track, Prop_Send, "m_flPlaybackRate", 0.0);
	return true;
}

/** A stock prop at the player in his team's colour, noted as his `part`; -1 when it cannot be made. */
static int Look_Prop(int client, int part, const char[] model)
{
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
	DispatchKeyValue(prop, "disablereceiveshadows", "1");
	SetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity", client);
	TeleportEntity(prop, pos, angles, NULL_VECTOR);
	if (!DispatchSpawn(prop))
	{
		RemoveEntity(prop);
		return -1;
	}
	if (GetClientTeam(client) == TANKS_BLU)
	{
		SetEntityRenderColor(prop, 130, 170, 255, 255);
	}
	else
	{
		SetEntityRenderColor(prop, 255, 140, 130, 255);
	}
	s_iPart[client][part] = EntIndexToEntRef(prop);
	return prop;
}

/** Is every part of it still there? The game or another plugin can remove props. */
bool Look_IsWhole(int client)
{
	if (!s_bMade[client])
	{
		return false;
	}
	for (int part = 0; part < LOOK_PARTS; part++)
	{
		if (EntRefToEntIndex(s_iPart[client][part]) <= MaxClients)
		{
			return false;
		}
	}
	return true;
}

/** Removes every entity of the tank and shows the class again. Safe to call at any time. */
void Look_Remove(int client)
{
	if (!s_bMade[client])
	{
		return;
	}
	s_bMade[client] = false;
	for (int part = LOOK_PARTS - 1; part >= 0; part--) // the children first
	{
		int prop = EntRefToEntIndex(s_iPart[client][part]);
		s_iPart[client][part] = INVALID_ENT_REFERENCE;
		if (prop > MaxClients && IsValidEntity(prop))
		{
			RemoveEntity(prop);
		}
	}
	if (IsClientInGame(client) && GetEntProp(client, Prop_Send, "m_nRenderFX") == LOOK_HIDDEN_FX)
	{
		SetEntProp(client, Prop_Send, "m_nRenderFX", s_iFxBefore[client]);
	}
}

/** The tracks turn as fast as he drives. */
void Look_Roll(int client)
{
	if (!s_bMade[client])
	{
		return;
	}
	float velocity[3], angles[3], ahead[3];
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	GetClientAbsAngles(client, angles);
	GetAngleVectors(angles, ahead, NULL_VECTOR, NULL_VECTOR);
	float rate = Rules_TrackRate(GetVectorDotProduct(velocity, ahead), TANKS_SCALE);
	for (int part = LOOK_PART_TRACK_L; part <= LOOK_PART_TRACK_R; part++)
	{
		int track = EntRefToEntIndex(s_iPart[client][part]);
		if (track > MaxClients && GetEntPropFloat(track, Prop_Send, "m_flPlaybackRate") != rate)
		{
			SetEntPropFloat(track, Prop_Send, "m_flPlaybackRate", rate);
		}
	}
}

/** Hats of every tank, those that came later too: they would stick out of the roof. */
void Look_HideHats()
{
	int worn = -1;
	while ((worn = FindEntityByClassname(worn, "tf_wearable*")) != -1)
	{
		int client = GetEntPropEnt(worn, Prop_Send, "m_hOwnerEntity");
		if (client >= 1 && client <= MaxClients && s_bMade[client])
		{
			Look_Hide(client, worn);
		}
	}
}

/** Not drawn until Look_ShowHidden; what is hidden already stays as it is. */
void Look_Hide(int client, int entity)
{
	int mode = view_as<int>(GetEntityRenderMode(entity));
	if (mode == view_as<int>(RENDER_NONE))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity), free = -1;
	for (int i = 0; i < s_iHiddenCount[client]; i++)
	{
		if (s_iHidden[client][i] == ref)
		{
			SetEntityRenderMode(entity, RENDER_NONE); // somebody showed it again; its first mode is noted
			return;
		}
		if (free == -1 && EntRefToEntIndex(s_iHidden[client][i]) == INVALID_ENT_REFERENCE)
		{
			free = i;
		}
	}
	if (free == -1)
	{
		if (s_iHiddenCount[client] >= LOOK_HIDDEN_MAX)
		{
			return;
		}
		free = s_iHiddenCount[client]++;
	}
	s_iHidden[client][free] = ref;
	s_iHiddenMode[client][free] = mode;
	SetEntityRenderMode(entity, RENDER_NONE);
}

void Look_ShowHidden(int client)
{
	for (int i = 0; i < s_iHiddenCount[client]; i++)
	{
		int entity = EntRefToEntIndex(s_iHidden[client][i]);
		if (entity > MaxClients && IsValidEntity(entity))
		{
			SetEntityRenderMode(entity, view_as<RenderMode>(s_iHiddenMode[client][i]));
		}
	}
	s_iHiddenCount[client] = 0;
}
