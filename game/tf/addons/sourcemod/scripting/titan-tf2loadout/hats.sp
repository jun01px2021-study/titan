// titan-tf2loadout: the hats of a loadout (#1726). They go on first; the
// player's own stay when they share no place on the body with one of them (TF2's
// equip regions), up to three hats in all. TF2 gives the player's own hats back
// at the next resupply and takes ours off.

/** Own hats looked at: a player wears three, a plugin may add some. */
#define HATS_OWN_MAX 16

/* The hats this plugin put on (client * TF2L_HATS + n). */
static int s_iHatRef[(MAXPLAYERS + 1) * TF2L_HATS];

void Hats_Forget(int client)
{
	Counters_ForgetHats(client);
	for (int i = 0; i < TF2L_HATS; i++)
	{
		s_iHatRef[client * TF2L_HATS + i] = INVALID_ENT_REFERENCE;
	}
}

/** Ours from before, when TF2 left one on. */
static void Hats_RemoveOurs(int client)
{
	for (int i = 0; i < TF2L_HATS; i++)
	{
		int hat = EntRefToEntIndex(s_iHatRef[client * TF2L_HATS + i]);
		if (hat > MaxClients && GetEntPropEnt(hat, Prop_Send, "m_hOwnerEntity") == client)
		{
			TF2_RemoveWearable(client, hat);
		}
	}
	Hats_Forget(client);
}

/** The loadout's hats for this class; what was given goes on `list`. */
void Hats_Give(int client, TFClassType cls, char[] list, int maxlen)
{
	Hats_RemoveOurs(client);
	Tf2Item hats[TF2L_HATS];
	int mask[TF2L_HATS], group[TF2L_HATS];
	int count = g_hSDKEquipWearable == null ? 0 : Hats_Pick(client, cls, hats, mask, group);
	if (count == 0)
	{
		return;
	}
	Hats_ClearOwn(client, cls, mask, group, count);
	for (int i = 0; i < count; i++)
	{
		int hat = Items_Create(client, "tf_wearable", hats[i]);
		if (hat == -1)
		{
			continue;
		}
		Items_SetLook(hat, hats[i]);
		SDKCall(g_hSDKEquipWearable, client, hat);
		s_iHatRef[client * TF2L_HATS + i] = EntIndexToEntRef(hat);
		Counters_Put(client, TF2L_SLOTS + i, hat, hats[i]);
		Give_AddName(list, maxlen, hats[i].defindex, hat);
	}
}

/** The hats of the loadout that this class can wear together, with their equip regions. */
static int Hats_Pick(int client, TFClassType cls, Tf2Item hats[TF2L_HATS], int mask[TF2L_HATS], int group[TF2L_HATS])
{
	int count = 0;
	int items = Worn_Count(client);
	for (int i = 0; i < items && count < TF2L_HATS; i++)
	{
		Tf2Item item;
		Worn_Get(client, i, item);
		if (item.classType != view_as<int>(cls) || item.slot != Tf2Slot_Cosmetic || !Hats_CanWear(item.defindex, cls))
		{
			continue;
		}
		mask[count] = TF2Econ_GetItemEquipRegionMask(item.defindex);
		group[count] = TF2Econ_GetItemEquipRegionGroupBits(item.defindex);
		bool clash = false;
		for (int j = 0; j < count && !clash; j++)
		{
			clash = Tf2L_Clash(mask[j], group[j], mask[count], group[count]);
		}
		if (!clash)
		{
			hats[count] = item;
			count++;
		}
	}
	return count;
}

/** A hat this class has in TF2, and one that can be made here. */
bool Hats_CanWear(int defindex, TFClassType cls)
{
	char classname[64];
	return Tf2L_IsHatSlot(TF2Econ_GetItemLoadoutSlot(defindex, cls))
		&& TF2Econ_GetItemClassName(defindex, classname, sizeof(classname)) && StrEqual(classname, "tf_wearable");
}

/** The player's own hats that do not fit next to the loadout's come off. */
static void Hats_ClearOwn(int client, TFClassType cls, const int[] ours, const int[] oursGroup, int ourCount)
{
	int own[HATS_OWN_MAX], mask[HATS_OWN_MAX], group[HATS_OWN_MAX];
	int count = 0;
	int entity = -1;
	while (count < HATS_OWN_MAX && (entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (Hats_IsOwn(client, entity, cls))
		{
			int defindex = GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
			mask[count] = TF2Econ_GetItemEquipRegionMask(defindex);
			group[count] = TF2Econ_GetItemEquipRegionGroupBits(defindex);
			own[count++] = entity;
		}
	}
	int keep = Tf2L_KeepHats(ours, oursGroup, ourCount, mask, group, count);
	for (int i = 0; i < count; i++)
	{
		if (!(keep & (1 << i)))
		{
			TF2_RemoveWearable(client, own[i]);
		}
	}
}

/** A hat from the player's TF2 backpack: not a skin or another plugin's, a disguise's or a weapon's part. */
static bool Hats_IsOwn(int client, int entity, TFClassType cls)
{
	return GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client
		&& Tf2L_IsRealItem(GetEntProp(entity, Prop_Send, "m_iItemIDLow"), GetEntProp(entity, Prop_Send, "m_iItemIDHigh"))
		&& GetEntProp(entity, Prop_Send, "m_bDisguiseWearable") == 0
		&& GetEntPropEnt(entity, Prop_Send, "m_hWeaponAssociatedWith") == -1
		&& !TitanSkinCopy_Is(entity)
		&& Tf2L_IsHatSlot(TF2Econ_GetItemLoadoutSlot(GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"), cls));
}
