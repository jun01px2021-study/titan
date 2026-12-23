// titan-cosmetics: TF2's own gold on weapons under the Golden skin
// (titantf/titan#1659), server switch `titan_gold_stock`, on by default.
//
// The Golden Wrench's metal looks dark and blocky next to the body: its material
// puts the wrench's own texture on every model and a coarse reflection over it.
// The weapon models that have an Australium look carry a gold texture made for
// that very model. So the copy over such a weapon (skin_copy.sp) is made as an
// Australium item in its gold style, and the player's game draws the model's gold
// skin. No download. The real weapon keeps its item, so its stats, kill icon and
// what other plugins do with it stay the same.
//
// The game takes the skin number from the item of the copy and the model from
// what the copy is told to show. Two items do for all models, as their gold
// is skin 8 and 9 (red, blue) or skin 2 and 3: a weapon switch keeps the copy.
// The copy must not be linked to the weapon (m_hWeaponAssociatedWith): with a link
// the game asks the weapon's item for the skin.
//
// With the switch on, everything without such a gold keeps the gold tint alone:
// other weapons, hats and backpacks, and weapons whose parts move
// (SkinWeapons_Fits: miniguns, grenade launchers). The game does not tint
// the first person view, so those look normal to the player who holds them.
// Weapons that are gold by themselves (Golden Wrench, Saxxy, Golden Frying Pan)
// stay as they are.

/** Attribute "item style override", and the gold style of the Australium items. */
#define SKIN_ATTRIB_STYLE 542
#define SKIN_STOCK_STYLE 1.0
/** Australium items whose gold style is skin 8 and 9 (Rocket Launcher), and 2 and 3 (Black Box). */
#define SKIN_STOCK_ITEM_8 205
#define SKIN_STOCK_ITEM_2 228

/** Every weapon model of TF2 that has gold skins of its own and stands still: gold in skin 8 and 9. */
static const char s_sGold8[][] = {
	"models/weapons/c_models/c_flamethrower/c_flamethrower.mdl",
	"models/weapons/c_models/c_knife/c_knife.mdl",
	"models/weapons/c_models/c_medigun/c_medigun.mdl",
	"models/weapons/c_models/c_rocketlauncher/c_rocketlauncher.mdl",
	"models/weapons/c_models/c_scattergun.mdl",
	"models/weapons/c_models/c_sniperrifle/c_sniperrifle.mdl",
	"models/weapons/c_models/c_stickybomb_launcher/c_stickybomb_launcher.mdl",
	"models/weapons/c_models/c_wrench/c_wrench.mdl",
};
/** The same with the gold in skin 2 and 3. */
static const char s_sGold2[][] = {
	"models/weapons/c_models/c_ambassador/c_ambassador.mdl",
	"models/weapons/c_models/c_axtinguisher/c_axtinguisher_pyro.mdl",
	"models/weapons/c_models/c_blackbox/c_blackbox.mdl",
	"models/workshop/weapons/c_models/c_blackbox/c_blackbox.mdl",
	"models/weapons/c_models/c_claymore/c_claymore.mdl",
	"models/weapons/c_models/c_double_barrel.mdl",
	"models/weapons/c_models/c_frontierjustice/c_frontierjustice.mdl",
	"models/weapons/c_models/c_frying_pan/c_frying_pan.mdl",
	"models/weapons/c_models/c_leechgun/c_leechgun.mdl",
	"models/weapons/c_models/c_smg/c_smg.mdl",
};

static ConVar s_cvStock;

void SkinStock_Init()
{
	s_cvStock = CreateConVar("titan_gold_stock", "1",
		"Golden skin: weapons in TF2's own Australium gold, everything else in the gold tint, no wrench metal (#1659)", _, true, 0.0, true, 1.0);
	s_cvStock.AddChangeHook(SkinStock_OnChange);
}

/** No wrench metal: TF2's own gold where there is one, the tint elsewhere. */
bool SkinStock_On()
{
	return s_cvStock.BoolValue;
}

public void SkinStock_OnChange(ConVar convar, const char[] before, const char[] after)
{
	LogMessage("Golden skin: TF2's own gold on weapons is %s now.", SkinStock_On() ? "on" : "off");
	for (int client = 1; client <= MaxClients; client++)
	{
		SkinWeapons_OnStock(client);
	}
}

/**
 * The item a copy of `entity`, which shows the model of index `model`, is made as to be gold; 0 when TF2 has no gold of it.
 * The style is an attribute, so 0 without tf2attributes too: a 64-bit server (HK Idle) has none and shows the tint alone.
 */
int SkinStock_Item(int entity, int model)
{
	char path[PLATFORM_MAX_PATH];
	if (!g_bAttrib || !SkinCast_Path(entity, model, path, sizeof(path)))
	{
		return 0;
	}
	for (int row = 0; row < sizeof(s_sGold8); row++)
	{
		if (StrEqual(path, s_sGold8[row]))
		{
			return SKIN_STOCK_ITEM_8;
		}
	}
	for (int row = 0; row < sizeof(s_sGold2); row++)
	{
		if (StrEqual(path, s_sGold2[row]))
		{
			return SKIN_STOCK_ITEM_2;
		}
	}
	return 0;
}

/** Golden Wrench, Saxxy, Golden Frying Pan: gold of their own, which a tint or a copy would only spoil. */
bool SkinStock_IsGold(int weapon)
{
	int item = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
	return item == 169 || item == 423 || item == 1071;
}
