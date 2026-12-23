// titan-consumables: the paint spells of spells.sp (titantf/titan#1681): Die
// Job, Chromatic Corruption, Putrescent Pigmentation, Spectral Spectrum and
// Sinister Staining on every paintable cosmetic the player wears.
//
// A player's game reads a cosmetic's paint once and keeps it, so the attribute
// has to be on the cosmetic when it first shows. New cosmetics get it in
// post_inventory_application, the frame they are made in. TF2 keeps the ones
// that fit the loadout across respawns; those are taken off and made again by
// the game's own resupply. That refills health and ammo, so it only happens
// inside a spawn room, where the lockers do the same.

/** Seconds between two resupplies of one player that no item use asked for. */
#define SPELL_PAINT_RETRY 30.0
#define SPELL_PAINT_MAX 16

// tf_econ_data, optional: without it every cosmetic counts as paintable.
native bool TF2Econ_GetItemDefinitionString(int itemdef, const char[] key, char[] buffer, int maxlen, const char[] defaultValue = "");

/** The cosmetics (entity references) seen at the last inventory event; null before the first. */
static ArrayList s_hSeen[MAXPLAYERS + 1];
static float s_flRebuilt[MAXPLAYERS + 1];

/** A plugin load on a running server: the cosmetics already worn are not new. */
void SpellPaint_Init()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client))
		{
			SpellPaint_Remember(client);
		}
	}
}

void SpellPaint_ResetClient(int client)
{
	delete s_hSeen[client];
	s_flRebuilt[client] = 0.0;
}

static bool SpellPaint_IsPaintable(int definition)
{
	if (TitanSpell_IsWeaponWearable(definition))
	{
		return false;
	}
	if (GetFeatureStatus(FeatureType_Native, "TF2Econ_GetItemDefinitionString") != FeatureStatus_Available)
	{
		return true;
	}
	char value[8];
	TF2Econ_GetItemDefinitionString(definition, "capabilities/paintable", value, sizeof(value), "0");
	return StringToInt(value) != 0;
}

/** The paintable cosmetics of the player's own TF2 backpack (what a plugin puts on has no item id). */
static int SpellPaint_Worn(int client, int worn[SPELL_PAINT_MAX])
{
	int count = 0;
	int entity = -1;
	while (count < SPELL_PAINT_MAX && (entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") != client
			|| GetEntProp(entity, Prop_Send, "m_bDisguiseWearable") != 0)
		{
			continue;
		}
		int high = GetEntProp(entity, Prop_Send, "m_iItemIDHigh");
		int low = GetEntProp(entity, Prop_Send, "m_iItemIDLow");
		if ((high == 0 && low == 0) || (high == -1 && low == -1))
		{
			continue;
		}
		if (SpellPaint_IsPaintable(GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex")))
		{
			worn[count++] = entity;
		}
	}
	return count;
}

static void SpellPaint_Remember(int client)
{
	int worn[SPELL_PAINT_MAX];
	int count = SpellPaint_Worn(client, worn);
	delete s_hSeen[client];
	s_hSeen[client] = new ArrayList();
	for (int i = 0; i < count; i++)
	{
		s_hSeen[client].Push(EntIndexToEntRef(worn[i]));
	}
}

/** Cosmetics made in this frame get the paint before anyone sees them. */
void SpellPaint_OnInventory(int client)
{
	int spell = Spells_Wanted(client, TitanSpell_Paint);
	if (spell != -1 && g_bAttrib)
	{
		char name[64];
		TitanSpell_AttributeName(TitanSpell_Paint, name, sizeof(name));
		int worn[SPELL_PAINT_MAX];
		int count = SpellPaint_Worn(client, worn);
		for (int i = 0; i < count; i++)
		{
			if (s_hSeen[client] == null || s_hSeen[client].FindValue(EntIndexToEntRef(worn[i])) == -1)
			{
				TF2Attrib_SetByName(worn[i], name, TitanSpell_Value(spell));
			}
		}
	}
	SpellPaint_Remember(client);
}

/** Does the cosmetic show what the spells say? Without a paint spell it must not have the attribute. */
static bool SpellPaint_IsRight(int entity, int spell)
{
	if (spell != -1)
	{
		return Spells_Has(entity, TitanSpell_Paint, TitanSpell_Value(spell));
	}
	char name[64];
	TitanSpell_AttributeName(TitanSpell_Paint, name, sizeof(name));
	return TF2Attrib_GetByName(entity, name) == Address_Null;
}

bool SpellPaint_IsShown(int client, int spell)
{
	int worn[SPELL_PAINT_MAX];
	int count = SpellPaint_Worn(client, worn);
	for (int i = 0; i < count; i++)
	{
		if (SpellPaint_IsRight(worn[i], spell))
		{
			return true;
		}
	}
	return false;
}

/** Refusals before the consume (the paint is put on at once, or not spent). */
bool SpellPaint_CheckUsable(int client)
{
	int worn[SPELL_PAINT_MAX];
	if (SpellPaint_Worn(client, worn) == 0)
	{
		Titan_PrintPlain(client, "\x07FF4040You wear no cosmetic that can be painted. Equip one first. The item was not consumed.");
		return false;
	}
	if (!Warp_InSpawnRoom(client))
	{
		Titan_PrintPlain(client, "\x07FF4040Paint spells go on in a spawn room. Use it there. The item was not consumed.");
		return false;
	}
	return true;
}

/**
 * Make the cosmetics match the paint spell that is on. Outside a spawn room it
 * waits for the next spawn or resupply. `asked` = for an item use, right now.
 */
void SpellPaint_Refresh(int client, bool asked)
{
	if (!g_bAttrib || !Cons_IsHuman(client) || !IsPlayerAlive(client)
		|| (!asked && s_flRebuilt[client] > 0.0 && GetEngineTime() - s_flRebuilt[client] < SPELL_PAINT_RETRY))
	{
		return;
	}
	int spell = Spells_Wanted(client, TitanSpell_Paint);
	int worn[SPELL_PAINT_MAX];
	int count = SpellPaint_Worn(client, worn);
	int wrong = 0;
	for (int i = 0; i < count; i++)
	{
		if (!SpellPaint_IsRight(worn[i], spell))
		{
			worn[wrong++] = worn[i];
		}
	}
	if (wrong == 0 || !Warp_InSpawnRoom(client))
	{
		return;
	}
	s_flRebuilt[client] = GetEngineTime();
	for (int i = 0; i < wrong; i++)
	{
		TF2_RemoveWearable(client, worn[i]);
	}
	TF2_RegeneratePlayer(client); // makes them again: SpellPaint_OnInventory paints them
}
