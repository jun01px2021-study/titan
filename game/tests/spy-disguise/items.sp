// spy-disguise-test.sp: the hats and weapons of a disguise, and what stays after one.

/* --------------------------------- the items ------------------------------- */

/** The attributes put on an item in the game: number=value, in order. */
void Looks(int entity, char[] out, int maxlen)
{
	int ids[20];
	int count = TF2Attrib_ListDefIndices(entity, ids);
	out[0] = '\0';
	for (int id = 0; id < 3000; id++)
	{
		for (int i = 0; i < count && i < sizeof(ids); i++)
		{
			if (ids[i] == id)
			{
				Address attribute = TF2Attrib_GetByDefIndex(entity, id);
				Format(out, maxlen, "%s %d=%x", out, id, attribute == Address_Null ? 0 : view_as<int>(TF2Attrib_GetValue(attribute)));
				break;
			}
		}
	}
}

int Item(int entity)
{
	return GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
}

/** dsg_items <name>: each hat and the held weapon of the target, against what the disguise has. */
Action Command_Items(int args)
{
	char name[64], wants[256], has[256];
	GetCmdArg(1, name, sizeof(name));
	int target = g_iBot[Who_Target], spy = g_iBot[Who_Spy], entity = -1, worn = 0;
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") != target || IsDisguiseWearable(entity) || TitanSkinCopy_Is(entity))
		{
			continue;
		}
		worn++;
		int copy = -1;
		while ((copy = FindEntityByClassname(copy, "tf_wearable")) != -1)
		{
			if (GetEntPropEnt(copy, Prop_Send, "m_hOwnerEntity") == spy && IsDisguiseWearable(copy) && Item(copy) == Item(entity))
			{
				break;
			}
		}
		Looks(entity, wants, sizeof(wants));
		has[0] = '\0';
		if (copy != -1)
		{
			Looks(copy, has, sizeof(has));
		}
		Judge(copy != -1 && StrEqual(wants, has), "%s: hat %d with%s, the disguise has %s%s", name, Item(entity), wants, copy == -1 ? "none" : "it with", has);
	}
	Judge(worn >= 2, "%s: the target wears %d hats", name, worn);
	int held = GetEntPropEnt(spy, Prop_Send, "m_hDisguiseWeapon"), own = GetPlayerWeaponSlot(target, 0);
	if (own != -1)
	{
		Looks(own, wants, sizeof(wants));
		has[0] = '\0';
		if (held != -1)
		{
			Looks(held, has, sizeof(has));
		}
		Judge(held != -1 && Item(held) == Item(own) && StrEqual(wants, has) && GetEntProp(held, Prop_Send, "m_iWorldModelIndex") == GetEntProp(own, Prop_Send, "m_iWorldModelIndex"),
			"%s: weapon %d with%s, the disguise holds %d with%s", name, Item(own), wants, held == -1 ? -1 : Item(held), has);
	}
	LogMessage("DSG info %s: disguise body %d, target body %d, own hats of the Spy %d", name, GetEntProp(spy, Prop_Send, "m_iDisguiseBody"),
		GetEntProp(target, Prop_Send, "m_nBody"), Wearables(spy, false));
	return Plugin_Handled;
}

int Wearables(int client, bool disguise)
{
	int entity = -1, count = 0;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client && IsDisguiseWearable(entity) == disguise)
		{
			count++;
		}
	}
	return count;
}

/** The target holds a weapon as the custom weapons are made (titan-robotweapons equip.sp, titan-legends weapon-give.sp). */
Action Command_Custom(int args)
{
	int target = g_iBot[Who_Target];
	TF2_RemoveWeaponSlot(target, 0);
	int weapon = CreateEntityByName("tf_weapon_rocketlauncher");
	SetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex", 205);
	SetEntProp(weapon, Prop_Send, "m_bInitialized", 1);
	SetEntProp(weapon, Prop_Send, "m_iEntityLevel", 100);
	SetEntProp(weapon, Prop_Send, "m_iEntityQuality", 6);
	DispatchSpawn(weapon);
	SetEntProp(weapon, Prop_Send, "m_bValidatedAttachedEntity", 1);
	EquipPlayerWeapon(target, weapon);
	TF2Attrib_RemoveAll(weapon);
	TF2Attrib_SetByDefIndex(weapon, 2, 5.0);      // damage
	TF2Attrib_SetByDefIndex(weapon, 2025, 3.0);   // killstreak, with a sheen
	TF2Attrib_SetByDefIndex(weapon, 2014, 6.0);
	TF2Attrib_SetByDefIndex(weapon, 2027, 1.0);   // Australium
	SetEntPropEnt(target, Prop_Send, "m_hActiveWeapon", weapon);
	LogMessage("DSG custom weapon in hand");
	return Plugin_Handled;
}

/** The Spy wears a skin of their own now (titan-cosmetics, part 1). */
bool OwnSkin()
{
	Part part;
	for (int i = 0; i < g_hParts.Length; i++)
	{
		g_hParts.GetArray(i, part);
		if (part.kind == Kind_Own && part.plugin == 4 && part.part == 1 && EntRefToEntIndex(part.ref) > MaxClients)
		{
			return true;
		}
	}
	return false;
}

/** dsg_left <name>: what is left on the Spy when there is no disguise. */
Action Command_Left(int args)
{
	char name[64];
	GetCmdArg(1, name, sizeof(name));
	int spy = g_iBot[Who_Spy], copies = 0;
	for (int i = 0; i < g_hParts.Length; i++)
	{
		if (g_hParts.Get(i, Part::kind) != Kind_Own && EntRefToEntIndex(g_hParts.Get(i, Part::ref)) > MaxClients)
		{
			copies++;
		}
	}
	int worn = Wearables(spy, true), effect = GetEntProp(spy, Prop_Send, "m_nRenderFX");
	// 6 hides the plain body under a skin of their own; 23 is the game's mark on a dead player.
	bool body = effect == 0 || (effect == 6 && OwnSkin()) || (effect == 23 && !IsPlayerAlive(spy));
	Judge(copies == 0 && worn == 0 && GetEntPropEnt(spy, Prop_Send, "m_hDisguiseWeapon") == -1 && body,
		"%s: %d copies left, %d hats of a disguise, weapon %d, body effect %d%s", name, copies, worn, GetEntPropEnt(spy, Prop_Send, "m_hDisguiseWeapon"),
		effect, OwnSkin() ? " under their own skin" : "");
	LogMessage("DSG info %s: %d entities on the server", name, GetEntityCount());
	return Plugin_Handled;
}
