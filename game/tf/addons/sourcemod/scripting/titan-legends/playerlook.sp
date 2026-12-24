// titan-legends: a player who looks like a legend (#1229). The "Be Legend"
// items of titan-consumables turn a player into the legend of a slot for a
// round: titan-consumables owns the item, the health, the power and the way
// back (playerboss.sp); this file only answers whether this server allows it,
// who the legend is, and puts the legend's weapons and cosmetics on the player.
// Nothing here is kept: no fight, no pool, no loot, no legend slot is taken.

/** AskPluginLoad2: the natives. */
void PlayerLook_RegisterNatives()
{
	CreateNative("TitanLegends_NormalModeHere", Native_NormalModeHere);
	CreateNative("TitanLegends_GetLegend", Native_GetLegend);
	CreateNative("TitanLegends_DressPlayer", Native_DressPlayer);
	CreateNative("TitanLegends_ArmPlayer", Native_ArmPlayer);
}

/** The egg's rule for a normal server (#1125, #1155): no robot server, no story map, a mode and a map with legends. */
public any Native_NormalModeHere(Handle plugin, int params)
{
	char reason[128];
	return !g_bRobotServer && Legends_StoryAllows(g_bStoryMap, false) && Egg_ModeAllows(reason, sizeof(reason));
}

/** Index in the poll of the awake legend of `slot`, -1 when none can fight or the poll is old. */
static int PlayerLook_Find(int slot)
{
	return Legends_EggSlotValid(slot) && Poll_IsLive() ? Egg_FindSlot(slot) : -1;
}

public any Native_GetLegend(Handle plugin, int params)
{
	int index = PlayerLook_Find(GetNativeCell(1));
	char title[128], model[PLATFORM_MAX_PATH];
	if (index == -1 || !Legends_RobotModel(g_Legends[index].classType, model, sizeof(model)))
	{
		return false;
	}
	Legends_Title(g_Legends[index], title, sizeof(title));
	SetNativeString(2, title, GetNativeCell(3), true);
	SetNativeCellRef(4, g_Legends[index].classType);
	SetNativeCellRef(5, Legends_PowerFromKey(g_Legends[index].power));
	SetNativeString(6, model, GetNativeCell(7), true);
	return true;
}

static bool PlayerLook_CanDress(int client)
{
	return client > 0 && client <= MaxClients && IsClientInGame(client) && IsPlayerAlive(client) && !Legends_IsLegend(client);
}

public any Native_DressPlayer(Handle plugin, int params)
{
	int client = GetNativeCell(1);
	int index = PlayerLook_Find(GetNativeCell(2));
	if (index == -1 || !PlayerLook_CanDress(client) || view_as<int>(TF2_GetPlayerClass(client)) != g_Legends[index].classType)
	{
		return false;
	}
	Legend legend;
	legend = g_Legends[index];
	Spawn_StripWearables(client);
	for (int i = 0; i < legend.weaponCount; i++)
	{
		Spawn_GiveWeapon(client, legend.classType, legend.weapons[i]);
	}
	for (int i = 0; i < legend.cosmeticCount; i++)
	{
		Spawn_GiveCosmetic(client, legend.classType, legend.cosmetics[i], legend.cosmeticPaint[i], legend.cosmeticStyle[i], legend.cosmeticUnusual[i]);
	}
	PlayerLook_Ready(client, GetPlayerWeaponSlot(client, 0) != -1 ? 0 : 2);
	return true;
}

public any Native_ArmPlayer(Handle plugin, int params)
{
	int client = GetNativeCell(1), defindex = GetNativeCell(2);
	if (!PlayerLook_CanDress(client))
	{
		return false;
	}
	Spawn_StripWearables(client);
	if (defindex > 0)
	{
		Spawn_GiveWeapon(client, view_as<int>(TF2_GetPlayerClass(client)), defindex);
	}
	for (int slot = 0; slot <= 5; slot++)
	{
		if (slot != 2)
		{
			TF2_RemoveWeaponSlot(client, slot);
		}
	}
	PlayerLook_Ready(client, 2);
	return true;
}

/** x1000 servers: the new weapons get the stats every weapon has there (#1601). Then full ammo and the weapon in hand. */
static void PlayerLook_Ready(int client, int slot)
{
	for (int i = 0; i < 3; i++)
	{
		int weapon = GetPlayerWeaponSlot(client, i);
		if (weapon > MaxClients)
		{
			TitanX1000_Boost(client, weapon);
		}
	}
	Spawn_RefillAmmo(client);
	Titan_SwitchToSlot(client, slot);
}
