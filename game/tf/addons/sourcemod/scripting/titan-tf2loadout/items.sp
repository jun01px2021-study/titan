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
#define ATTR_STYLE        542
#define ATTR_WEAR         725
#define ATTR_SKIN         834  // whole number
#define ATTR_KILLSTREAKER 2013
#define ATTR_SHEEN        2014
#define ATTR_KILLSTREAK   2025
#define ATTR_AUSTRALIUM   2027 // whole number
#define ATTR_FESTIVE      2053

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

/** ", Strange, Australium, style 1, 12 kills": the quality, what makes a weapon gold and its count, read back from the item itself, for the log. */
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
	Address style = TF2Attrib_GetByDefIndex(entity, ATTR_STYLE);
	if (style != Address_Null)
	{
		Format(text, maxlen, "%s, style %d", text, RoundToNearest(TF2Attrib_GetValue(style)));
	}
	Address kills = TF2Attrib_GetByDefIndex(entity, ATTR_KILLS);
	if (kills != Address_Null)
	{
		Format(text, maxlen, "%s, %d kills", text, view_as<int>(TF2Attrib_GetValue(kills)));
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
