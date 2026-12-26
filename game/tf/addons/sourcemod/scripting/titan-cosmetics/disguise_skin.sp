// titan-cosmetics: the skin a disguised Spy copies of the player in the
// disguise (#1841), Golden, Ice and Silver, with the hats and the weapon under it. The
// enemies of the Spy see it; the Spy and their team see none of it, as before.
//
// Nothing here hides the Spy: that once made disguised Spies invisible (#109,
// #556). To an enemy TF2 draws a disguised Spy with the plain class model and with
// what is marked as a disguise wearable. The statue is such a wearable: the same
// body on the same bones, drawn after the plain one and over it. When it is
// missing for any reason, the plain disguise shows, as in stock TF2.
//
// The hats and the weapon of a disguise are entities that only enemies draw,
// so they get the tint and the copies that the real player has on theirs.
//
// TF2 copies every worn item of the target, also the ones we made for a skin
// (skin-copy.inc), and without our model: the disguise wore a stray hat then.
// Those come off.
//
// Other skins need the plain body hidden: disguise_model.sp. The Fox Tail hides nothing: skin_tail.sp.

/** The statue the disguise copied, -1 is none; kept until it ends, also when the target dies or leaves. */
static int s_iKind[MAXPLAYERS + 1] = { -1, ... };
/** The target's weapons are covered too ("Skin Covers Weapons"). */
static bool s_bWeapons[MAXPLAYERS + 1];
static int s_iBody[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };

/** The disguise is on, or its target lives and may have changed. */
void DisguiseSkin_Copy(int spy, int target, bool first)
{
	int kind = DisguiseSkin_Of(spy, target);
	bool weapons = SkinWeapons_On(target);
	if (kind != s_iKind[spy] || weapons != s_bWeapons[spy])
	{
		DisguiseSkin_End(spy);
		s_iKind[spy] = kind;
		s_bWeapons[spy] = weapons;
	}
	DisguiseSkin_Draw(spy);
	if (first && kind != -1)
	{
		LogMessage("Disguise: %N copies the skin of %N for the enemy team: %s, body %s, weapon %s", spy, target, g_sStatueSkin[kind],
			EntRefToEntIndex(s_iBody[spy]) > MaxClients ? "on" : Titan_ShowsDisguise(spy) ? "NOT on" : "after the cloak", weapons ? "too" : "in its own look");
	}
}

/** The STATUE_* of `target` when they have it on this life and the disguise is of their class, else -1. */
static int DisguiseSkin_Of(int spy, int target)
{
	char model[PLATFORM_MAX_PATH];
	int cls = GetEntProp(spy, Prop_Send, "m_nDisguiseClass");
	if (cls != Skin_ClassIndex(target) || Cosmetics_NoSkinMode())
	{
		return -1;
	}
	int kind = Skin_Statue(g_sSkinLive[target]);
	// A living target who shows nothing now, not hidden: another plugin's model is on them, or skins are off for them.
	if (kind == -1 || (IsPlayerAlive(target) && !Titan_IsHidden(target) && !SkinApply_LeavesStatue(target)))
	{
		return -1;
	}
	return SkinStatue_ModelOf(cls, kind, model, sizeof(model)) ? kind : -1;
}

/** The disguise ends: nothing of the copied skin stays. */
void DisguiseSkin_End(int spy)
{
	DisguiseSkin_Hide(spy);
	if (s_iKind[spy] != -1)
	{
		s_iKind[spy] = -1;
		DisguiseSkin_Dress(spy, -1);
	}
}

/** Cloaked on top of the disguise: what we added goes at once, TF2 fades the rest. */
void DisguiseSkin_Hide(int spy)
{
	int body = EntRefToEntIndex(s_iBody[spy]);
	s_iBody[spy] = INVALID_ENT_REFERENCE;
	SkinCopy_RemoveFor(spy, SKIN_END_DISGUISE);
	if (body <= MaxClients || !IsValidEntity(body))
	{
		return;
	}
	if (IsClientInGame(spy) && GetEntPropEnt(body, Prop_Send, "m_hOwnerEntity") == spy)
	{
		TF2_RemoveWearable(spy, body);
	}
	else
	{
		RemoveEntity(body);
	}
}

/** The disguise shows now (Titan_ShowsDisguise): what is missing goes on, the rest stays as it is. */
void DisguiseSkin_Draw(int spy)
{
	if (!Titan_ShowsDisguise(spy))
	{
		DisguiseSkin_Hide(spy);
		return;
	}
	DisguiseSkin_Dress(spy, s_iKind[spy]);
	if (s_iKind[spy] == -1)
	{
		return;
	}
	int body = EntRefToEntIndex(s_iBody[spy]);
	if (body <= MaxClients)
	{
		body = DisguiseSkin_Body(spy);
	}
	if (body != -1)
	{
		// The same parts as the disguise body under it (a helmet below a hat). A body colour is not for the statue.
		SetEntProp(body, Prop_Send, "m_nBody", GetEntProp(spy, Prop_Send, "m_iDisguiseBody"));
		SkinStatue_Shade(body, s_iKind[spy]);
	}
}

/** The statue model as a disguise wearable: only the enemies of the Spy draw it. -1 when it cannot be made now. */
static int DisguiseSkin_Body(int spy)
{
	char model[PLATFORM_MAX_PATH];
	if (!SkinStatue_ModelOf(GetEntProp(spy, Prop_Send, "m_nDisguiseClass"), s_iKind[spy], model, sizeof(model)))
	{
		return -1;
	}
	int body = SkinApply_GiveWearable(spy, PrecacheModel(model, true));
	if (body == -1)
	{
		return -1;
	}
	SkinCopy_Disguise(body);
	SetEntProp(body, Prop_Send, "m_iTeamNum", GetEntProp(spy, Prop_Send, "m_nDisguiseTeam"));
	// Same body on the same bones: in the pass of the see-through things it is drawn after the plain one.
	SetEntityRenderMode(body, RENDER_TRANSCOLOR);
	s_iBody[spy] = EntIndexToEntRef(body);
	return body;
}

/** Hats, worn weapons and the held weapon of the disguise in the look of `kind`; -1 in their own colours. Our own stray items come off. */
static void DisguiseSkin_Dress(int spy, int kind)
{
	static const char worn[][] = { "tf_wearable", "tf_wearable_demoshield", "tf_wearable_razorback" };
	if (!IsClientInGame(spy))
	{
		return;
	}
	for (int i = 0; i < sizeof(worn); i++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, worn[i])) != -1)
		{
			if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") != spy || GetEntProp(entity, Prop_Send, "m_bDisguiseWearable") == 0
				|| EntIndexToEntRef(entity) == s_iBody[spy] || DisguiseModel_Is(spy, entity) || SkinTail_IsCopy(spy, entity)
				|| SkinCopy_Owns(spy, entity))
			{
				continue;
			}
			if (TitanSkinCopy_Is(entity))
			{
				TF2_RemoveWearable(spy, entity);
				continue;
			}
			bool weapon = i > 0 || SkinCovers_IsWeapon(GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
				|| GetEntPropEnt(entity, Prop_Send, "m_hWeaponAssociatedWith") != -1;
			if (kind == -1 || (weapon && !s_bWeapons[spy]))
			{
				DisguiseSkin_Plain(entity);
			}
			else if (weapon)
			{
				SkinCopy_Tint(entity, kind);
			}
			else
			{
				SkinCovers_DressDisguise(spy, entity, kind);
			}
		}
	}
	int held = GetEntPropEnt(spy, Prop_Send, "m_hDisguiseWeapon");
	if (Titan_IsValidEnt(held))
	{
		DisguiseSkin_Weapon(spy, held, s_bWeapons[spy] ? kind : -1);
	}
}

/** The weapon the disguise holds: the tint, and in gold or silver the same copy that lies over the real player's. */
static void DisguiseSkin_Weapon(int spy, int weapon, int kind)
{
	int shown, model = SkinWeapons_Model(weapon);
	int look = kind != -1 && kind != STATUE_ICE && model > 0 ? SkinWeapons_Look(weapon, model, shown, kind) : -1;
	if (kind == -1 || (kind == STATUE_GOLD && SkinWeapons_IsOwnGold(weapon)))
	{
		DisguiseSkin_Plain(weapon);
		return;
	}
	SkinCopy_Tint(weapon, kind);
	if (look != -1 && SkinCopy_Of(spy, weapon) == -1)
	{
		SkinCopy_Make(spy, weapon, shown, kind, SKIN_ENDS_DISGUISE, SKIN_COPY_OVER | SKIN_COPY_DISGUISE | s_iLookFlags[look], s_iLookItem[look]);
	}
}

static void DisguiseSkin_Plain(int entity)
{
	SetEntityRenderMode(entity, RENDER_NORMAL);
	SetEntityRenderColor(entity, 255, 255, 255, 255);
}
