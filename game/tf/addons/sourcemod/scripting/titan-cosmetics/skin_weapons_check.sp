// titan-cosmetics: what the weapons of a golden, ice or silver player look like, read back
// from the entities (titantf/titan#1549, #1659; skin_weapons.sp puts it on). For the
// server log, sm_golden_check, sm_ice_check and sm_silver_check, and an Australium robot's weapon.

/** Exactly one of the copies `refs` (first person or not) is drawn, and it draws `weapon` in the look of `kind`. */
static bool SkinWeapons_IsCovered(int client, const int refs[SKIN_WEAPON_COPIES], int weapon, bool first = false, int kind = STATUE_GOLD)
{
	int shown = 0, right = 0, model = SkinWeapons_Model(weapon), copied;
	int look = SkinWeapons_Look(weapon, model, copied, kind);
	if (first)
	{
		look = SkinWeapons_First(look, kind);
	}
	for (int i = 0; i < SKIN_WEAPON_COPIES; i++)
	{
		int copy = EntRefToEntIndex(refs[i]);
		if (!SkinCopy_Owns(client, copy) || !SkinCopy_IsShown(copy))
		{
			continue;
		}
		shown++;
		bool draws = s_iLookItem[i] != 0 ? SkinCopy_DrawsStock(client, copy, weapon, model, s_iLookItem[i])
			: GetEntPropEnt(copy, Prop_Send, "m_hWeaponAssociatedWith") == weapon
				&& (i >= SKIN_WEAPON_PAINT ? SkinPaint_Draws(copy, weapon, model, kind) : SkinCopy_Draws(copy, weapon, model, STATUE_GOLD));
		right += i == look && draws ? 1 : 0;
	}
	return shown == 1 && right == 1;
}

/** A robot's weapon is gold with a copy, or by itself. `how` says which way, or why it is not. */
bool SkinWeapons_HasGold(int client, int weapon, char[] how, int size)
{
	int copied, model = SkinWeapons_Model(weapon);
	SkinWeapons_Bare(client, weapon, model, how, size);
	if (how[0] != '\0')
	{
		return false;
	}
	int look = SkinWeapons_Look(weapon, model, copied);
	bool gold = look == -1 || SkinWeapons_IsCovered(client, g_iWeaponWorld[client], weapon);
	strcopy(how, size, !gold ? "no copy (entity limit, or no TF2Items)" : look == -1 ? "gold of its own"
		: look == SKIN_WEAPON_METAL ? "gold metal copy" : look == SKIN_WEAPON_CAST ? "copy with our gold model"
		: look >= SKIN_WEAPON_PAINT ? "copy in gold paint" : "copy in TF2's own gold");
	return gold;
}

/** The weapon in the hands looks like the statue `kind`, as the switch asks. `text` says how, for the log. */
bool SkinWeapons_Shows(int client, int kind, char[] text, int size)
{
	int weapon = SkinWeapons_Active(client);
	if (weapon == -1)
	{
		strcopy(text, size, "no weapon in the hands");
		return false;
	}
	char name[64];
	GetEntityClassname(weapon, name, sizeof(name));
	if (!SkinWeapons_On(client))
	{
		FormatEx(text, size, "%s in its own look (switched off)", name);
		return true;
	}
	int color[4];
	GetEntityRenderColor(weapon, color[0], color[1], color[2], color[3]);
	// The prop of a taunt has the tint, whatever the weapon is.
	bool own = kind == STATUE_GOLD && SkinWeapons_IsOwnGold(weapon) && !SkinTaunt_Is(client);
	bool tinted = own ? color[0] + color[1] + color[2] == 3 * 255 : color[0] == g_iStatueTint[kind][0] && color[1] == g_iStatueTint[kind][1] && color[2] == g_iStatueTint[kind][2];
	bool covered = kind != STATUE_ICE && SkinWeapons_IsCovered(client, g_iWeaponWorld[client], weapon, false, kind);
	bool first = kind != STATUE_ICE && (SkinWeapons_IsCovered(client, g_iWeaponView[client], weapon, true, kind) || (kind == STATUE_GOLD && SkinBow_IsGold(client, weapon)));
	int copied, model = SkinWeapons_Model(weapon);
	int look = kind != STATUE_ICE ? SkinWeapons_Look(weapon, model, copied, kind) : -1;
	char metal[8];
	strcopy(metal, sizeof(metal), kind == STATUE_SILVER ? "silver" : "gold");
	char over[128], bare[32];
	SkinWeapons_Bare(client, weapon, model, bare, sizeof(bare));
	if (look != -1 && bare[0] != '\0')
	{
		look = -1;
		FormatEx(over, sizeof(over), ", no %s over it now: %s", metal, bare);
	}
	else if (look >= SKIN_WEAPON_PAINT)
	{
		int alpha, item = SkinPaint_Item(weapon, model, alpha, kind);
		FormatEx(over, sizeof(over), ", %s%s paint%s as item %d, %d of 255", covered ? "" : "WITHOUT its ", metal, covered ? " over it" : "", item, alpha);
	}
	else if (look >= SKIN_WEAPON_STOCK_8)
	{
		// What the copy was read back to be, for the bots' proof of the route.
		char path[PLATFORM_MAX_PATH];
		SkinCast_Path(weapon, model, path, sizeof(path));
		FormatEx(over, sizeof(over), ", %s as item %d style 1 on %s", covered ? "TF2's own gold over it" : "WITHOUT its gold", s_iLookItem[look],
			path[FindCharInString(path, '/', true) + 1]);
	}
	else if (kind == STATUE_GOLD)
	{
		strcopy(over, sizeof(over), own ? ", gold of its own" : !covered ? ", WITHOUT its gold" : look == SKIN_WEAPON_CAST ? ", our gold model over it" : ", in gold metal");
	}
	FormatEx(text, size, "%s %s%s%s", name, tinted ? (own ? "untinted" : "tinted") : "NOT tinted", over, first ? ", in first person too" : "");
	return tinted && color[3] == 255 && covered == (look != -1);
}

/** No copy is left and every weapon shows in full: nothing of a statue skin is on them. */
bool SkinWeapons_Clean(int client)
{
	int color[4];
	for (int slot = 0; slot < SKIN_WEAPON_SLOTS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (!Titan_IsValidEnt(weapon))
		{
			continue;
		}
		GetEntityRenderColor(weapon, color[0], color[1], color[2], color[3]);
		if (color[0] != g_Cos[client].bodyR || color[1] != g_Cos[client].bodyG || color[2] != g_Cos[client].bodyB || color[3] != 255)
		{
			return false;
		}
	}
	return !SkinCopy_Any(client);
}
