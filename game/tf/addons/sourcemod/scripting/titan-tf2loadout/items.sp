// titan-tf2loadout: one item of a loadout as an entity (#1726): a stock weapon
// or wearable with the item's number and look. It has no number in a backpack,
// so TF2 takes it away at the next resupply and gives the player their own.
//
// An attribute is a float or, for a few, the bits of a whole number; which one
// is fixed in TF2's item schema (`stored_as_integer`).

#define ATTR_UNUSUAL      134
#define ATTR_PAINT        142
#define ATTR_KILLS        214  // whole number: the count of a Strange item, "Kills" without a kind of its own
#define ATTR_PAINT_BLU    261
#define ATTR_PART         379  // whole number: the count of the first Strange Part, 381 and 383 of the others
#define ATTR_PART_TYPE    380  // what the first one counts, 382 and 384 of the others
#define ATTR_STYLE        542
#define ATTR_WEAR         725
#define ATTR_SKIN         834  // whole number
#define ATTR_KILLSTREAKER 2013
#define ATTR_SHEEN        2014
#define ATTR_KILLSTREAK   2025
#define ATTR_AUSTRALIUM   2027 // whole number
#define ATTR_FESTIVE      2053

/** Attributes of an item TF2 tells the players' games about; it leaves out the ones after that. */
#define ITEMS_ATTRS_MAX   20

/** CTFPlayer::EquipWearable, null when tf2.titan has no line for it: no hats, boots or shields then. */
Handle g_hSDKEquipWearable;

void Items_Start()
{
	GameData conf = new GameData("tf2.titan");
	if (conf != null)
	{
		StartPrepSDKCall(SDKCall_Player);
		if (PrepSDKCall_SetFromConf(conf, SDKConf_Virtual, "CTFPlayer::EquipWearable"))
		{
			PrepSDKCall_AddParameter(SDKType_CBaseEntity, SDKPass_Pointer);
			g_hSDKEquipWearable = EndPrepSDKCall();
		}
		delete conf;
	}
	if (g_hSDKEquipWearable == null)
	{
		LogError("titan-tf2loadout: CTFPlayer::EquipWearable missing from tf2.titan gamedata: loadouts give no hats");
	}
}

/** The bare item, not on the player yet; -1 when it could not be made. */
int Items_Create(int client, const char[] classname, const Tf2Item item)
{
	if (!Titan_CanSpawnEntity())
	{
		return -1;
	}
	int entity = CreateEntityByName(classname);
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return -1;
	}
	char netClass[64];
	GetEntityNetClass(entity, netClass, sizeof(netClass));
	SetEntData(entity, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), item.defindex);
	SetEntData(entity, FindSendPropInfo(netClass, "m_bInitialized"), 1);
	int quality = Tf2L_Quality(item.quality, item.unusual);
	SetEntData(entity, FindSendPropInfo(netClass, "m_iEntityLevel"), Tf2L_Level(quality));
	SetEntData(entity, FindSendPropInfo(netClass, "m_iEntityQuality"), quality);
	// TF2 throws a weapon of another account on the ground when the player gets a new one (Weapons_CheckDropped).
	SetEntProp(entity, Prop_Send, "m_iAccountID", GetSteamAccountID(client));
	SetEntProp(entity, Prop_Send, "m_bValidatedAttachedEntity", 1);
	DispatchSpawn(entity);
	return entity;
}

static void Items_SetWhole(int entity, int attr, int value)
{
	TF2Attrib_SetByDefIndex(entity, attr, view_as<float>(value));
}

/** The count TF2 shows on a Strange weapon (#1886). */
void Items_SetKills(int entity, int kills)
{
	Items_SetWhole(entity, ATTR_KILLS, kills);
}

/** The Strange Parts and their counts (#1911), each where the item has room for its two attributes. */
void Items_SetParts(int entity, const Tf2Item item)
{
	int listed[ITEMS_ATTRS_MAX];
	int room = item.partCount > 0 ? ITEMS_ATTRS_MAX - TF2Attrib_ListDefIndices(entity, listed) : 0;
	for (int i = 0; i < item.partCount && room >= 2; i++)
	{
		Items_SetWhole(entity, ATTR_PART + 2 * i, item.partCounts[i]);
		TF2Attrib_SetByDefIndex(entity, ATTR_PART_TYPE + 2 * i, float(item.partTypes[i]));
		room -= 2;
	}
}

/** The newest count goes on each part the item has. */
void Items_ShowParts(int client, int entity, int defindex)
{
	for (int i = 0; i < TF2L_PARTS; i++)
	{
		Address type = TF2Attrib_GetByDefIndex(entity, ATTR_PART_TYPE + 2 * i);
		if (type != Address_Null)
		{
			Items_SetWhole(entity, ATTR_PART + 2 * i, Fetch_CountOf(client, defindex, RoundToNearest(TF2Attrib_GetValue(type))));
		}
	}
}

/** An attribute that is 0 for none. */
static void Items_SetNumber(int entity, int attr, int value)
{
	if (value > 0)
	{
		TF2Attrib_SetByDefIndex(entity, attr, float(value));
	}
}

/** How the item looks. Its stats are those of its item number. */
void Items_SetLook(int entity, const Tf2Item item)
{
	if (item.skin > 0)
	{
		Items_SetWhole(entity, ATTR_SKIN, item.skin);
		TF2Attrib_SetByDefIndex(entity, ATTR_WEAR, Tf2L_Wear(item.wear));
	}
	if (item.australium)
	{
		Items_SetWhole(entity, ATTR_AUSTRALIUM, 1);
	}
	int style = Tf2L_Style(item.style, item.australium);
	if (style >= 0)
	{
		TF2Attrib_SetByDefIndex(entity, ATTR_STYLE, float(style));
	}
	if (item.festive)
	{
		TF2Attrib_SetByDefIndex(entity, ATTR_FESTIVE, 1.0);
	}
	if (Tf2L_CountsKills(item.quality, item.slot))
	{
		Items_SetKills(entity, item.kills);
	}
	Items_SetNumber(entity, ATTR_UNUSUAL, item.unusual);
	Items_SetNumber(entity, ATTR_PAINT, item.paint);
	Items_SetNumber(entity, ATTR_PAINT_BLU, item.paint2);
	Items_SetNumber(entity, ATTR_KILLSTREAK, item.killstreak);
	Items_SetNumber(entity, ATTR_SHEEN, item.sheen);
	Items_SetNumber(entity, ATTR_KILLSTREAKER, item.killstreaker);
	for (int i = 0; i < item.spellCount; i++)
	{
		TF2Attrib_SetByDefIndex(entity, item.spellAttrs[i], item.spellValues[i]);
	}
}

/** Adds ", <word> <number>" when the item has the attribute. `whole`: it is kept as the bits of a whole number. */
static void Items_AddNumber(int entity, int attr, const char[] word, char[] text, int maxlen, bool whole = false)
{
	Address address = TF2Attrib_GetByDefIndex(entity, attr);
	if (address == Address_Null)
	{
		return;
	}
	float value = TF2Attrib_GetValue(address);
	Format(text, maxlen, "%s, %s %d", text, word, whole ? view_as<int>(value) : RoundToNearest(value));
}

/**
 * ", Strange, Australium, style 1, effect 701, killstreak 3, sheen 7, spell 1004 3, 12 kills": the quality, all that
 * makes its look and its count, read back from the item itself, for the log.
 */
void Items_Extras(int entity, char[] text, int maxlen)
{
	text[0] = '\0';
	if (entity <= MaxClients)
	{
		return;
	}
	char quality[24];
	Tf2L_QualityName(GetEntProp(entity, Prop_Send, "m_iEntityQuality"), quality, sizeof(quality));
	FormatEx(text, maxlen, ", %s", quality);
	Address gold = TF2Attrib_GetByDefIndex(entity, ATTR_AUSTRALIUM);
	if (gold != Address_Null && view_as<int>(TF2Attrib_GetValue(gold)) != 0)
	{
		StrCat(text, maxlen, ", Australium");
	}
	if (TF2Attrib_GetByDefIndex(entity, ATTR_FESTIVE) != Address_Null)
	{
		StrCat(text, maxlen, ", Festive");
	}
	Items_AddNumber(entity, ATTR_STYLE, "style", text, maxlen);
	Items_AddNumber(entity, ATTR_SKIN, "skin", text, maxlen, true);
	Items_AddNumber(entity, ATTR_UNUSUAL, "effect", text, maxlen);
	Items_AddNumber(entity, ATTR_PAINT, "paint", text, maxlen);
	Items_AddNumber(entity, ATTR_KILLSTREAK, "killstreak", text, maxlen);
	Items_AddNumber(entity, ATTR_SHEEN, "sheen", text, maxlen);
	Items_AddNumber(entity, ATTR_KILLSTREAKER, "killstreaker", text, maxlen);
	for (int attr = TF2L_SPELL_FIRST; attr <= TF2L_SPELL_LAST; attr++)
	{
		char word[16];
		FormatEx(word, sizeof(word), "spell %d", attr);
		Items_AddNumber(entity, attr, word, text, maxlen);
	}
	Address kills = TF2Attrib_GetByDefIndex(entity, ATTR_KILLS);
	if (kills != Address_Null)
	{
		Format(text, maxlen, "%s, %d kills", text, view_as<int>(TF2Attrib_GetValue(kills)));
	}
	for (int i = 0; i < TF2L_PARTS; i++)
	{
		Address type = TF2Attrib_GetByDefIndex(entity, ATTR_PART_TYPE + 2 * i);
		Address count = TF2Attrib_GetByDefIndex(entity, ATTR_PART + 2 * i);
		if (type != Address_Null && count != Address_Null)
		{
			int what = RoundToNearest(TF2Attrib_GetValue(type));
			Format(text, maxlen, what == TF2L_ROBOTS ? "%s, %d robots" : "%s, %d of part %d", text, view_as<int>(TF2Attrib_GetValue(count)), what);
		}
	}
}

/** Its name in TF2's item list, for the log. */
void Items_Name(int defindex, char[] name, int maxlen)
{
	if (!TF2Econ_GetItemName(defindex, name, maxlen))
	{
		strcopy(name, maxlen, "item");
	}
}
