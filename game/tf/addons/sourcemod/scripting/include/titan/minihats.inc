// Mini hats (titantf/titan#1998): TF2 hats for pets (pets_tf2) and for Engineer
// buildings (buildinghats), one item type for both. Up to three stand on each
// other. An item's `function` is the `slug` of a row here.
//
// Every model is one of TF2's own, so nobody downloads anything. The website's
// copy of these rows and of MiniHat_Place is packages/contracts/src/mini-hats.ts;
// scripts/game/mini-hats.test.ts keeps the two the same. A new hat is a new row
// at the END of both. Reading the worn hats and making them is minihats-worn.inc.
#if defined _titan_minihats_included
 #endinput
#endif
#define _titan_minihats_included

/** Hats on one pet, and on one building. */
#define MINIHAT_LIMIT 3
/** The part of its height a hat sinks into what it stands on. */
#define MINIHAT_SINK 0.12

enum struct MiniHatRow
{
	char slug[24];
	char model[80];
	float x;      // the middle of its lower half, in the units of its model
	float y;
	float base;   // its lowest point
	float height;
	float fit;    // its model scale on a stand one unit wide
}

static const MiniHatRow s_MiniHats[] =
{
	{ "dueler", "models/player/items/all_class/dueler_spy.mdl", 2.21, -0.02, 1.15, 18.98, 0.0685 },
	{ "gifting_man", "models/player/items/all_class/generous_spy.mdl", 1.93, 0.62, -0.92, 23.99, 0.0542 },
	{ "philateler", "models/player/items/all_class/stamper_spy.mdl", 2.15, -0.02, 1.47, 15.58, 0.0797 },
	{ "bounty_hat", "models/player/items/all_class/treasure_hat_01_spy.mdl", 2.69, 0.08, 3.24, 10.10, 0.0883 },
	{ "treasure_hat", "models/player/items/all_class/treasure_hat_02_spy.mdl", 2.69, 0.08, 3.24, 10.90, 0.0883 },
	{ "point_and_shoot", "models/player/items/all_class/trn_wiz_hat_soldier.mdl", 1.83, 0.00, 1.08, 19.24, 0.0676 },
	{ "headsplitter", "models/player/items/all_class/headsplitter_demo.mdl", 0.20, -1.87, 6.32, 6.88, 0.1402 },
	{ "killer_exclusive", "models/player/items/all_class/pcg_hat_medic.mdl", 1.70, 0.00, 2.46, 5.96, 0.1076 },
	{ "munitionne", "models/player/items/all_class/sd_rocket_sniper.mdl", 0.38, -0.50, 5.41, 10.22, 0.1058 },
	{ "voodoo_juju", "models/player/items/all_class/voodoojuju_hat_spy.mdl", -1.19, 0.04, 76.92, 9.23, 0.0963 },
	{ "wiki_cap", "models/player/items/all_class/wikicap_spy.mdl", 2.11, -0.01, 2.71, 5.30, 0.1316 },
	{ "crones_dome", "models/workshop/player/items/all_class/witchhat/witchhat_heavy.mdl", -0.12, 0.09, -3.89, 14.90, 0.0585 },
	{ "world_traveler", "models/player/items/all_class/world_traveller_medic.mdl", 1.36, -0.01, 1.97, 8.70, 0.0744 },
	{ "antlers", "models/player/items/all_class/xms_antlers_heavy.mdl", 3.04, 0.00, 4.55, 9.50, 0.0859 },
	{ "bmoc", "models/player/items/all_class/xms_santa_hat_scout.mdl", 1.17, 0.97, 1.45, 8.47, 0.1198 },
	{ "head_of_steam", "models/player/items/all_class/xms_steamwhistle_spy.mdl", 1.50, -0.42, 4.33, 11.47, 0.1133 },
	{ "undeniable_wealth", "models/player/items/soldier/treasure_hat_oct.mdl", -3.65, 0.54, -1.50, 16.06, 0.0641 },
	{ "conspiracy_cap", "models/player/items/all_class/all_class_reddit_scout_hat.mdl", -0.44, 0.04, 7.27, 7.61, 0.1708 },
	{ "ebenezer", "models/player/items/all_class/xms_winter_joy_hat_scout.mdl", 0.67, -0.09, 2.96, 6.85, 0.1028 },
	{ "slight_return", "models/player/items/demo/demo_bonehat.mdl", 0.73, 0.12, 0.14, 13.38, 0.0972 },
	{ "lofi_longwave", "models/player/items/demo/hardhat_tower.mdl", 1.93, -0.02, 2.73, 12.96, 0.1003 },
	{ "summer_hat", "models/player/items/heavy/summer_hat_heavy.mdl", 2.11, -0.04, 3.53, 5.61, 0.1071 },
	{ "proof_of_purchase", "models/player/items/demo/veteran_hat.mdl", 1.15, 0.00, 2.23, 6.51, 0.0869 },
	{ "engineers_cap", "models/player/items/engineer/engineer_train_hat.mdl", 2.40, 0.00, 2.57, 5.84, 0.1229 },
	{ "aperture_hard_hat", "models/player/items/engineer/hardhat.mdl", 2.21, 1.24, 3.65, 6.13, 0.1096 },
	{ "towering_pillar", "models/player/items/engineer/hat_first_nr.mdl", 1.33, 0.08, 3.95, 18.52, 0.0702 },
	{ "noble_amassment", "models/player/items/engineer/hat_second_nr.mdl", 1.33, 0.08, 3.95, 15.06, 0.0863 },
	{ "modest_pile", "models/player/items/engineer/hat_third_nr.mdl", 1.23, -0.02, 3.95, 6.25, 0.1149 },
	{ "tin_1000", "models/player/items/mvm_loot/engineer/robo_engy_hat.mdl", -0.26, 0.00, 69.46, 9.36, 0.1056 },
	{ "steel_toe", "models/player/items/pyro/boot_hat.mdl", 2.61, 0.18, 2.71, 15.58, 0.0834 },
	{ "bloodhound", "models/player/items/sniper/pn2_samhat_sniper.mdl", -3.81, 0.00, 80.54, 11.47, 0.0782 },
	{ "slope_scopers", "models/player/items/soldier/soldier_skihat_s1.mdl", 0.11, 0.02, -2.30, 9.25, 0.1405 },
	{ "max_head", "models/player/items/medic/medic_ttg_max.mdl", 1.69, 0.00, 3.29, 11.48, 0.1132 },
	{ "cheaters_lament", "models/player/items/all_class/all_halo.mdl", 0.15, 0.04, 5.97, 4.36, 0.1784 },
	{ "ghostly_gibus", "models/player/items/all_class/ghostly_gibus_scout.mdl", 0.79, 0.27, 3.05, 11.30, 0.1150 },
};

stock int MiniHat_Count()
{
	return sizeof(s_MiniHats);
}

/** The row of an item's function, -1 when it is not listed. */
stock int MiniHat_Find(const char[] slug)
{
	for (int row = 0; row < sizeof(s_MiniHats); row++)
	{
		if (StrEqual(s_MiniHats[row].slug, slug))
		{
			return row;
		}
	}
	return -1;
}

stock void MiniHat_Slug(int row, char[] slug, int maxlen)
{
	strcopy(slug, maxlen, s_MiniHats[row].slug);
}

stock void MiniHat_Model(int row, char[] model, int maxlen)
{
	strcopy(model, maxlen, s_MiniHats[row].model);
}

/**
 * The next hat of a stack on a stand `width` wide: its model scale, and where
 * the origin of its model goes from the middle of the stand. `top` is the top
 * of the stack so far, 0.0 for the lowest hat, and is raised by this one.
 */
stock void MiniHat_Place(int row, float width, float &top, float &scale, float origin[3])
{
	scale = width * s_MiniHats[row].fit;
	origin[0] = -s_MiniHats[row].x * scale;
	origin[1] = -s_MiniHats[row].y * scale;
	origin[2] = top - (MINIHAT_SINK * s_MiniHats[row].height + s_MiniHats[row].base) * scale;
	top += s_MiniHats[row].height * scale * (1.0 - 2.0 * MINIHAT_SINK);
}

/** The middle of the hat from the origin of its model, where its Unusual effect plays. */
stock void MiniHat_Middle(int row, float scale, float middle[3])
{
	middle[0] = s_MiniHats[row].x * scale;
	middle[1] = s_MiniHats[row].y * scale;
	middle[2] = (s_MiniHats[row].base + s_MiniHats[row].height * 0.5) * scale;
}
