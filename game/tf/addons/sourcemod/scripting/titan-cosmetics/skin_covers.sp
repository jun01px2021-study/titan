// titan-cosmetics: hats and other worn cosmetics under a statue skin
// (titantf/titan#1487, skin_statue.sp).
//
// Golden: a worn item draws the material its item definition names, which the
// client reads when the item first arrives, so a hat cannot turn gold in
// place. Each hat gets a cover: a second wearable with the same model whose
// item is the stock Golden Wrench (169), so it draws in that wrench's metal.
// The hat itself turns invisible. A cover is one entity per hat, 8 at most per
// player; without room for one (or without TF2Items) the hat keeps the tint.
//
// Ice: no stock item carries the ice material, so hats get an ice blue tint
// and no entity. On a paintable hat the game tints the paintable part only.
//
// On death all of it comes off first: the statue ragdoll puts the real gold or
// ice material on the hats too. The same when the skin comes off, or a
// disguise or cloak starts (SkinApply_Remove).

/** Golden Wrench: its item definition carries the gold metal and hides no body part. */
#define SKIN_COVER_ITEM 169
#define SKIN_COVERS_MAX 8
#define SKIN_EF_NODRAW 0x20

static int s_iCover[MAXPLAYERS + 1][SKIN_COVERS_MAX];
static int s_iCovered[MAXPLAYERS + 1][SKIN_COVERS_MAX];
static bool s_bSweep;

void SkinCovers_Reset(int client)
{
	for (int i = 0; i < SKIN_COVERS_MAX; i++)
	{
		s_iCover[client][i] = INVALID_ENT_REFERENCE;
		s_iCovered[client][i] = INVALID_ENT_REFERENCE;
	}
}

static bool SkinCovers_OwnedBy(int entity, int client)
{
	return entity > MaxClients && IsValidEntity(entity) && GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client;
}

/** A wearable that is a weapon (Gunboats, Darwin's Danger Shield, Ali Baba's Wee Booties, Mantreads, Bootlegger, Cozy Camper). */
static bool SkinCovers_IsWeapon(int item)
{
	return item == 133 || item == 231 || item == 405 || item == 444 || item == 608 || item == 642;
}

/** `entity` (a tf_wearable) is a hat or other cosmetic that shows on `client`: not ours, a weapon, part of one or a disguise. */
bool SkinCovers_IsHat(int client, int entity)
{
	if (!SkinCovers_OwnedBy(entity, client) || EntIndexToEntRef(entity) == g_iSkinWearable[client]
		|| GetEntProp(entity, Prop_Send, "m_bDisguiseWearable") != 0
		|| GetEntPropEnt(entity, Prop_Send, "m_hWeaponAssociatedWith") != -1
		|| SkinCovers_IsWeapon(GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
		|| GetEntProp(entity, Prop_Send, "m_nModelIndex") == 0
		|| (GetEntProp(entity, Prop_Send, "m_fEffects") & SKIN_EF_NODRAW) != 0)
	{
		return false;
	}
	for (int i = 0; i < SKIN_COVERS_MAX; i++)
	{
		if (EntRefToEntIndex(s_iCover[client][i]) == entity)
		{
			return false;
		}
	}
	return true;
}

/** The cover of `hat`, or -1. */
static int SkinCovers_Of(int client, int hat)
{
	for (int i = 0; i < SKIN_COVERS_MAX; i++)
	{
		if (EntRefToEntIndex(s_iCovered[client][i]) == hat)
		{
			int cover = EntRefToEntIndex(s_iCover[client][i]);
			return SkinCovers_OwnedBy(cover, client) ? cover : -1;
		}
	}
	return -1;
}

/** Every hat of the player looks like the statue `kind`. */
void SkinCovers_Put(int client, int kind)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (SkinCovers_IsHat(client, entity))
		{
			SkinCovers_Dress(client, entity, kind);
		}
	}
}

static void SkinCovers_Dress(int client, int hat, int kind)
{
	if (SkinCovers_Of(client, hat) != -1)
	{
		return;
	}
	SetEntityRenderMode(hat, RENDER_NORMAL);
	SetEntityRenderColor(hat, g_iStatueTint[kind][0], g_iStatueTint[kind][1], g_iStatueTint[kind][2], 255);
	if (kind != STATUE_GOLD)
	{
		return;
	}
	int slot = 0;
	while (slot < SKIN_COVERS_MAX && EntRefToEntIndex(s_iCover[client][slot]) != -1)
	{
		slot++;
	}
	if (slot == SKIN_COVERS_MAX || !Cosmetics_HasTF2Items())
	{
		return;
	}
	// Made as the hat itself, so the game gives it the hat's model for this class.
	int cover = SkinApply_GiveItem(client, GetEntProp(hat, Prop_Send, "m_iItemDefinitionIndex"));
	if (cover == -1)
	{
		return;
	}
	// From here on, before any client has seen it, its item is the Golden Wrench, without that item's own effects.
	SetEntProp(cover, Prop_Send, "m_iItemDefinitionIndex", SKIN_COVER_ITEM);
	SetEntProp(cover, Prop_Send, "m_bOnlyIterateItemViewAttributes", 1);
	int model = GetEntProp(hat, Prop_Send, "m_nModelIndex");
	int shown = GetEntProp(hat, Prop_Send, "m_nModelIndexOverrides", _, 0);
	if (shown == 0 && GetEntProp(cover, Prop_Send, "m_nModelIndex") != model)
	{
		shown = model;
	}
	if (shown < 0)
	{
		// A style whose model the game loads on demand: it cannot be named here, so this hat keeps the tint.
		TF2_RemoveWearable(client, cover);
		return;
	}
	if (shown > 0)
	{
		SetEntProp(cover, Prop_Send, "m_nModelIndexOverrides", shown, _, 0);
	}
	SetEntProp(cover, Prop_Send, "m_nBody", GetEntProp(hat, Prop_Send, "m_nBody"));
	SetEntityRenderColor(cover, g_iStatueTint[kind][0], g_iStatueTint[kind][1], g_iStatueTint[kind][2], 255);
	SetEntityRenderMode(hat, RENDER_TRANSCOLOR);
	SetEntityRenderColor(hat, 255, 255, 255, 0);
	s_iCover[client][slot] = EntIndexToEntRef(cover);
	s_iCovered[client][slot] = EntIndexToEntRef(hat);
}

static void SkinCovers_Kill(int client, int slot)
{
	int cover = EntRefToEntIndex(s_iCover[client][slot]);
	s_iCover[client][slot] = INVALID_ENT_REFERENCE;
	s_iCovered[client][slot] = INVALID_ENT_REFERENCE;
	if (cover <= MaxClients || !IsValidEntity(cover))
	{
		return;
	}
	if (IsClientInGame(client) && SkinCovers_OwnedBy(cover, client))
	{
		TF2_RemoveWearable(client, cover);
	}
	else
	{
		RemoveEntity(cover);
	}
}

/** All covers off and every hat visible in its own colours. */
void SkinCovers_Remove(int client)
{
	for (int i = 0; i < SKIN_COVERS_MAX; i++)
	{
		SkinCovers_Kill(client, i);
	}
	Titan_ColorWearables(client, 255, 255, 255, 255);
}

/** How many hats the living player wears, and how many of them show as the statue `kind`. */
int SkinCovers_Count(int client, int kind, int &hats)
{
	hats = 0;
	int done = 0, entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (!SkinCovers_IsHat(client, entity))
		{
			continue;
		}
		hats++;
		int color[4];
		GetEntityRenderColor(entity, color[0], color[1], color[2], color[3]);
		int cover = SkinCovers_Of(client, entity);
		if (cover != -1)
		{
			int shown = GetEntProp(cover, Prop_Send, "m_nModelIndexOverrides", _, 0);
			shown = shown != 0 ? shown : GetEntProp(cover, Prop_Send, "m_nModelIndex");
			int own = GetEntProp(entity, Prop_Send, "m_nModelIndexOverrides", _, 0);
			own = own != 0 ? own : GetEntProp(entity, Prop_Send, "m_nModelIndex");
			done += color[3] == 0 && shown == own && GetEntProp(cover, Prop_Send, "m_iItemDefinitionIndex") == SKIN_COVER_ITEM ? 1 : 0;
		}
		else if (kind == STATUE_ICE)
		{
			done += color[0] == g_iStatueTint[kind][0] && color[1] == g_iStatueTint[kind][1] && color[2] == g_iStatueTint[kind][2] ? 1 : 0;
		}
	}
	return done;
}

/** No cover is left and every hat shows in full: nothing of a statue skin is on them. */
bool SkinCovers_Clean(int client)
{
	for (int i = 0; i < SKIN_COVERS_MAX; i++)
	{
		if (s_iCover[client][i] != INVALID_ENT_REFERENCE)
		{
			return false;
		}
	}
	int entity = -1, color[4];
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (!SkinCovers_IsHat(client, entity))
		{
			continue;
		}
		GetEntityRenderColor(entity, color[0], color[1], color[2], color[3]);
		if (color[0] != g_Cos[client].bodyR || color[1] != g_Cos[client].bodyG || color[2] != g_Cos[client].bodyB || color[3] != 255)
		{
			return false;
		}
	}
	return true;
}

/** A cosmetic put on after the spawn: it has its owner, item and model one frame later. */
void SkinCovers_OnCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "tf_wearable"))
	{
		RequestFrame(Frame_SkinCoversWorn, EntIndexToEntRef(entity));
	}
}

public void Frame_SkinCoversWorn(int ref)
{
	int hat = EntRefToEntIndex(ref);
	if (hat <= MaxClients || !IsValidEntity(hat))
	{
		return;
	}
	int client = GetEntPropEnt(hat, Prop_Send, "m_hOwnerEntity");
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || !IsPlayerAlive(client)
		|| !SkinApply_LeavesStatue(client) || !SkinApply_Showing(client) || !SkinCovers_IsHat(client, hat))
	{
		return;
	}
	SkinCovers_Dress(client, hat, SkinStatue_Kind(client));
	SkinStatue_CopyBody(client);
}

/** A cosmetic taken off: its cover goes the frame after. */
void SkinCovers_OnDestroyed(int entity)
{
	if (s_bSweep || entity <= MaxClients || !IsValidEntity(entity))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	for (int client = 1; client <= MaxClients; client++)
	{
		for (int i = 0; i < SKIN_COVERS_MAX; i++)
		{
			if (s_iCovered[client][i] == ref)
			{
				s_bSweep = true;
				RequestFrame(Frame_SkinCoversSweep);
				return;
			}
		}
	}
}

public void Frame_SkinCoversSweep()
{
	s_bSweep = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		for (int i = 0; i < SKIN_COVERS_MAX; i++)
		{
			if (s_iCover[client][i] != INVALID_ENT_REFERENCE && !SkinCovers_OwnedBy(EntRefToEntIndex(s_iCovered[client][i]), client))
			{
				SkinCovers_Kill(client, i);
			}
		}
	}
}
