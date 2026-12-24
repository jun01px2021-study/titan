// titan-cosmetics: hats and other worn cosmetics under a statue skin
// (titantf/titan#1487, skin_statue.sp).
//
// The most worn ones have a gold and an ice model of our own (skin_cast.sp):
// the hat gets a copy with that model (skin_copy.sp) and turns invisible. That
// is one entity per hat, 8 at most per player.
//
// The others: Golden makes the copy in the Golden Wrench's metal. For ice no
// stock item has a material, so the hat gets a solid ice blue tint and no
// entity (see-through, it showed as patches: #1487). On a paintable hat the
// game tints the paintable part only. The same when there is no room for an
// entity, or no TF2Items, and for every golden hat and backpack while
// skin_stock.sp is switched on: a smooth tint instead of the wrench's metal.
//
// Silver (#1677): every hat gets a copy in a grey war paint (skin_paint.sp) and
// turns invisible; without tf2attributes it gets the tint, which is almost white.
//
// On death all of it comes off first: the statue ragdoll puts the real gold or
// ice material on the hats too. The same when the skin comes off, or a
// disguise or cloak starts (SkinApply_Remove).

static bool SkinCovers_OwnedBy(int entity, int client)
{
	return entity > MaxClients && IsValidEntity(entity) && GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client;
}

/** A wearable that is a weapon (Gunboats, Darwin's Danger Shield, Ali Baba's Wee Booties, Mantreads, Bootlegger, Cozy Camper). */
bool SkinCovers_IsWeapon(int item)
{
	return item == 133 || item == 231 || item == 405 || item == 444 || item == 608 || item == 642;
}

/** `entity` (a tf_wearable) is a hat or other cosmetic that shows on `client`: not ours, a weapon, part of one or a disguise. */
bool SkinCovers_IsHat(int client, int entity)
{
	return SkinCovers_OwnedBy(entity, client) && EntIndexToEntRef(entity) != g_iSkinWearable[client] && !SkinCopy_Owns(client, entity)
		&& GetEntProp(entity, Prop_Send, "m_bDisguiseWearable") == 0
		&& GetEntPropEnt(entity, Prop_Send, "m_hWeaponAssociatedWith") == -1
		&& !SkinCovers_IsWeapon(GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
		&& GetEntProp(entity, Prop_Send, "m_nModelIndex") != 0
		&& (GetEntProp(entity, Prop_Send, "m_fEffects") & SKIN_EF_NODRAW) == 0;
}

/** The index of the model the hat shows: its style's, else its own. */
static int SkinCovers_Model(int hat)
{
	int style = GetEntProp(hat, Prop_Send, "m_nModelIndexOverrides", _, 0);
	return style != 0 ? style : GetEntProp(hat, Prop_Send, "m_nModelIndex");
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

/** TF2 has no gold hats: with its own gold switched on they get the tint and no copy. */
static bool SkinCovers_TintOnly(int kind)
{
	return kind == STATUE_GOLD && SkinStock_On();
}

/** A hat of a disguise, for the enemies of the Spy (disguise_skin.sp). */
void SkinCovers_DressDisguise(int spy, int hat, int kind)
{
	SkinCovers_Dress(spy, hat, kind, SKIN_ENDS_DISGUISE, SKIN_COPY_DISGUISE);
}

static void SkinCovers_Dress(int client, int hat, int kind, int ends = SKIN_END_ALWAYS, int flags = 0)
{
	if (SkinCopy_Of(client, hat) != -1)
	{
		return;
	}
	SkinCopy_Tint(hat, kind);
	if (SkinCovers_TintOnly(kind))
	{
		return;
	}
	int model = SkinCovers_Model(hat);
	int cast = kind == STATUE_SILVER ? 0 : SkinCast_Of(hat, model);
	if (cast != 0 && SkinCopy_Make(client, hat, cast, kind, ends, SKIN_COPY_HIDE | SKIN_COPY_CAST | flags) != -1)
	{
		return;
	}
	if (kind == STATUE_GOLD)
	{
		// Made as the hat itself, so the game gives it the hat's model for this class.
		SkinCopy_Make(client, hat, model, kind, ends, SKIN_COPY_HIDE | flags, GetEntProp(hat, Prop_Send, "m_iItemDefinitionIndex"));
	}
	else if (kind == STATUE_SILVER && g_bAttrib)
	{
		SkinCopy_Make(client, hat, model, kind, ends, SKIN_COPY_HIDE | SKIN_COPY_PAINT | flags);
	}
}

/** All copies that end with `reason` (SKIN_END_*) off, the weapon's too, and every hat visible in its own colours. */
void SkinCovers_Remove(int client, int reason)
{
	SkinCopy_RemoveFor(client, reason);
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
		int cover = SkinCopy_Of(client, entity);
		if (cover != -1)
		{
			done += color[3] == 0 && SkinCopy_Draws(cover, entity, SkinCovers_Model(entity), kind) ? 1 : 0;
		}
		else if (kind != STATUE_GOLD || SkinCovers_TintOnly(kind))
		{
			done += color[0] == g_iStatueTint[kind][0] && color[1] == g_iStatueTint[kind][1] && color[2] == g_iStatueTint[kind][2] ? 1 : 0;
		}
	}
	return done;
}

/** How many of the player's hats show a model of our own (skin_cast.sp). */
int SkinCovers_CountCast(int client)
{
	int done = 0, entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		int cover = SkinCovers_IsHat(client, entity) ? SkinCopy_Of(client, entity) : -1;
		done += cover != -1 && GetEntProp(cover, Prop_Send, "m_iItemDefinitionIndex") != SKIN_COPY_GOLD_ITEM ? 1 : 0;
	}
	return done;
}

/** No copy is left and every hat shows in full: nothing of a statue skin is on them. */
bool SkinCovers_Clean(int client)
{
	if (SkinCopy_Any(client))
	{
		return false;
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
