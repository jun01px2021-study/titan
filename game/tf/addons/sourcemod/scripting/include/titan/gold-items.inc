// TF2's own Australium gold on weapons: which models and which items have it.
// titan-cosmetics puts it on the Golden skin and on an Australium robot's weapon
// (titantf/titan#1659, #1763), titan-robotweapons on the weapon such a robot drops
// (#1830). No game state here; tests in tests/robotweapons-kinds.sp.
#if defined _titan_gold_items_included
 #endinput
#endif
#define _titan_gold_items_included

/** Attribute "item style override", and the gold style: number 1 on every item that has one. */
#define SKIN_ATTRIB_STYLE 542
#define SKIN_STOCK_STYLE 1.0

/** TF2's plain weapons, and the "Upgradeable" twin that has a gold style: same class, model, stats and kill icon. */
stock const int TITAN_GOLD_PLAIN[] = { 4, 7, 13, 14, 15, 18, 19, 20, 21, 29 };
stock const int TITAN_GOLD_TWIN[] = { 194, 197, 200, 201, 202, 205, 206, 207, 208, 211 };
/** Weapons with a gold style of their own. */
stock const int TITAN_GOLD_STYLED[] = { 16, 36, 38, 45, 61, 132, 141, 194, 197, 200, 201, 202, 203, 205, 206, 207, 208, 211, 228, 424, 1082, 1085 };

/** Every weapon model of TF2 that has gold skins of its own: gold in skin 8 and 9. */
stock const char TITAN_GOLD_SKIN8[][] = {
	"models/weapons/c_models/c_flamethrower/c_flamethrower.mdl",
	"models/weapons/c_models/c_knife/c_knife.mdl",
	"models/weapons/c_models/c_medigun/c_medigun.mdl",
	"models/weapons/c_models/c_minigun/c_minigun.mdl",
	"models/weapons/c_models/c_rocketlauncher/c_rocketlauncher.mdl",
	"models/weapons/c_models/c_scattergun.mdl",
	"models/weapons/c_models/c_sniperrifle/c_sniperrifle.mdl",
	"models/weapons/c_models/c_stickybomb_launcher/c_stickybomb_launcher.mdl",
	"models/weapons/c_models/c_wrench/c_wrench.mdl",
};
/** The same with the gold in skin 2 and 3. */
stock const char TITAN_GOLD_SKIN2[][] = {
	"models/weapons/c_models/c_ambassador/c_ambassador.mdl",
	"models/weapons/c_models/c_axtinguisher/c_axtinguisher_pyro.mdl",
	"models/weapons/c_models/c_blackbox/c_blackbox.mdl",
	"models/workshop/weapons/c_models/c_blackbox/c_blackbox.mdl",
	"models/weapons/c_models/c_claymore/c_claymore.mdl",
	"models/weapons/c_models/c_double_barrel.mdl",
	"models/weapons/c_models/c_frontierjustice/c_frontierjustice.mdl",
	"models/weapons/c_models/c_frying_pan/c_frying_pan.mdl",
	"models/weapons/c_models/c_grenadelauncher/c_grenadelauncher.mdl",
	"models/weapons/c_models/c_leechgun/c_leechgun.mdl",
	"models/weapons/c_models/c_smg/c_smg.mdl",
	"models/weapons/c_models/c_tomislav/c_tomislav.mdl",
	"models/workshop/weapons/c_models/c_tomislav/c_tomislav.mdl",
};

/** The item number that shows `item` in gold: its own or its twin's; 0 when TF2 has none. */
stock int Titan_GoldItem(int item)
{
	for (int row = 0; row < sizeof(TITAN_GOLD_PLAIN); row++)
	{
		if (TITAN_GOLD_PLAIN[row] == item)
		{
			return TITAN_GOLD_TWIN[row];
		}
	}
	for (int row = 0; row < sizeof(TITAN_GOLD_STYLED); row++)
	{
		if (TITAN_GOLD_STYLED[row] == item)
		{
			return item;
		}
	}
	return 0;
}

/** The skin number of a weapon model's own gold for RED (BLU's is the next one): 8 or 2; 0 when it has none. */
stock int Titan_GoldSkin(const char[] model)
{
	for (int row = 0; row < sizeof(TITAN_GOLD_SKIN8); row++)
	{
		if (StrEqual(model, TITAN_GOLD_SKIN8[row]))
		{
			return 8;
		}
	}
	for (int row = 0; row < sizeof(TITAN_GOLD_SKIN2); row++)
	{
		if (StrEqual(model, TITAN_GOLD_SKIN2[row]))
		{
			return 2;
		}
	}
	return 0;
}
