// titan-cosmetics: the level medal worn on the chest (#204). The player puts a
// level medal in the Medal loadout slot (@hype/contracts/worn-medals) and
// wears the TF2 medal of that tier (medal_data.sp): one wearable per player.
//
// It comes back with the player's own items (spawn, resupply locker) and when
// the slot changes, and goes when they die, leave or change team. A hidden
// player (titan/hidden.inc) wears none, and a viewer who hides effects is not
// sent it. No timer and no per-frame work.
//
// It keeps the item level of SkinApply_GiveItem: SkinApply_HideName is only for
// items that are not for the player's class, and every medal is for all nine.

/* tf_econ_data: optional, without it the player's own TF2 medal stays on too. */
native int TF2Econ_GetItemEquipRegionMask(int defindex);
native int TF2Econ_GetItemEquipRegionGroupBits(int defindex);

#define MEDAL_FN_LEN 32
/* The item index of a wearable that is no TF2 item. */
#define MEDAL_NO_ITEM 0xFFFF
/* The rows of medal_data.sp. */
#define MEDAL_GRADES 6
#define MEDAL_NUMERALS 8
#define MEDAL_METALS 5
#define MEDAL_STARS 5

static int s_iMedal[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iMedalItem[MAXPLAYERS + 1];
/* The class it was made for: some medals have a model for each class. */
static TFClassType s_eMedalClass[MAXPLAYERS + 1];

void Medal_MarkOptional()
{
	MarkNativeAsOptional("TF2Econ_GetItemEquipRegionMask");
	MarkNativeAsOptional("TF2Econ_GetItemEquipRegionGroupBits");
}

void Medal_Init()
{
	HookEvent("post_inventory_application", Event_MedalInventory);
	HookEvent("player_death", Event_MedalGone);
	HookEvent("player_team", Event_MedalGone);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cosmetics_IsHuman(client))
		{
			Medal_Later(client);
		}
	}
}

/** Spawn and resupply: TF2 gives the player's items again, ours follow. */
public void Event_MedalInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (Cosmetics_IsHuman(client))
	{
		Medal_Later(client);
	}
}

/** Death (a Dead Ringer's fake one too: the cloak keeps it off) and a team change. */
public void Event_MedalGone(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0)
	{
		Medal_Remove(client);
	}
}

/** A new preset, or another item in the slot. */
void Medal_OnSection(int client, const char[] section)
{
	if (StrEqual(section, "loadout"))
	{
		Medal_Later(client);
	}
}

/** One frame later, when the items, conditions and loadout of now are all set. */
void Medal_Later(int client)
{
	RequestFrame(Frame_Medal, GetClientUserId(client));
}

public void Frame_Medal(int userid)
{
	int client = GetClientOfUserId(userid);
	if (Cosmetics_IsHuman(client))
	{
		Medal_Update(client);
	}
}

/** The player wears the medal of their slot, or none. Safe to call again. */
static void Medal_Update(int client)
{
	int item = Medal_Chosen(client);
	if (item == 0 || !SkinApply_Allowed(client) || Titan_IsHidden(client))
	{
		Medal_Remove(client);
		return;
	}
	if (!Medal_Wears(client, item))
	{
		Medal_Remove(client);
		int medal = SkinApply_GiveItem(client, item);
		if (medal == -1)
		{
			return;
		}
		s_iMedal[client] = EntIndexToEntRef(medal);
		s_iMedalItem[client] = item;
		s_eMedalClass[client] = TF2_GetPlayerClass(client);
		SDKHook(medal, SDKHook_SetTransmit, Medal_Transmit);
	}
	Medal_ClearOwn(client, item);
}

static bool Medal_Wears(int client, int item)
{
	int medal = EntRefToEntIndex(s_iMedal[client]);
	return medal > MaxClients && IsValidEntity(medal) && s_iMedalItem[client] == item
		&& s_eMedalClass[client] == TF2_GetPlayerClass(client)
		&& GetEntPropEnt(medal, Prop_Send, "m_hOwnerEntity") == client;
}

/** The TF2 item of the medal in the player's slot; 0 for an empty slot. */
static int Medal_Chosen(int client)
{
	char fn[MEDAL_FN_LEN];
	if (!g_bApi || !TitanAPI_GetString(client, "loadout.slots.medal.function", fn, sizeof(fn)))
	{
		return 0;
	}
	return Medal_Item(fn);
}

/** "medal:career-<grade>-<numeral>" or "medal:prestige-<metal>-<stars>" to its item; 0 for anything else. */
static int Medal_Item(const char[] fn)
{
	int group, step;
	if (Medal_Tier(fn, "medal:career-", group, step))
	{
		return step < MEDAL_NUMERALS && group < MEDAL_GRADES ? g_iCareerMedal[step * MEDAL_GRADES + group] : 0;
	}
	if (Medal_Tier(fn, "medal:prestige-", group, step))
	{
		return group < MEDAL_METALS && step < MEDAL_STARS ? g_iPrestigeMedal[group * MEDAL_STARS + step] : 0;
	}
	return 0;
}

/** Reads "<prefix><group>-<step>", one digit each; `step` counts from 1 in the name and from 0 here. */
static bool Medal_Tier(const char[] fn, const char[] prefix, int &group, int &step)
{
	int at = strlen(prefix);
	if (StrContains(fn, prefix) != 0 || strlen(fn) != at + 3 || fn[at + 1] != '-')
	{
		return false;
	}
	group = fn[at] - '0';
	step = fn[at + 2] - '1';
	return group >= 0 && step >= 0;
}

/**
 * The player's own TF2 medal comes off while they wear ours: both sit on the
 * same place. TF2 gives it back at the next resupply or spawn without ours.
 */
static void Medal_ClearOwn(int client, int item)
{
	if (GetFeatureStatus(FeatureType_Native, "TF2Econ_GetItemEquipRegionMask") != FeatureStatus_Available
		|| GetFeatureStatus(FeatureType_Native, "TF2Econ_GetItemEquipRegionGroupBits") != FeatureStatus_Available)
	{
		return;
	}
	int mask = TF2Econ_GetItemEquipRegionMask(item);
	int group = TF2Econ_GetItemEquipRegionGroupBits(item);
	int ours = EntRefToEntIndex(s_iMedal[client]);
	int own[8], count = 0, entity = -1;
	while (count < sizeof(own) && (entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (entity == ours || !SkinCovers_IsHat(client, entity))
		{
			continue;
		}
		int other = GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
		// Not a TF2 item: tf_econ_data throws on it, and the own medal would stay on.
		if (other == MEDAL_NO_ITEM)
		{
			continue;
		}
		if ((mask & TF2Econ_GetItemEquipRegionGroupBits(other)) != 0 || (group & TF2Econ_GetItemEquipRegionMask(other)) != 0)
		{
			own[count++] = entity;
		}
	}
	for (int i = 0; i < count; i++)
	{
		TF2_RemoveWearable(client, own[i]);
	}
}

/** A viewer who hides effects is not sent the medal. */
public Action Medal_Transmit(int entity, int viewer)
{
	Effects_SetFlags(entity);
	return viewer > 0 && viewer <= MaxClients && g_bHideEffects[viewer] ? Plugin_Handled : Plugin_Continue;
}

void Medal_Remove(int client)
{
	int medal = EntRefToEntIndex(s_iMedal[client]);
	s_iMedal[client] = INVALID_ENT_REFERENCE;
	s_iMedalItem[client] = 0;
	if (medal <= MaxClients || !IsValidEntity(medal))
	{
		return;
	}
	if (IsClientInGame(client) && GetEntPropEnt(medal, Prop_Send, "m_hOwnerEntity") == client)
	{
		TF2_RemoveWearable(client, medal);
	}
	else
	{
		RemoveEntity(medal);
	}
}
