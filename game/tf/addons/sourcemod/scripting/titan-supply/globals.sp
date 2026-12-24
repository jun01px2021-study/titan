// Constants and shared state of titan-supply (legacy titan/loot/supply/variable.sp).

#define LOOTING_DISTANCE 2.5
#define LOOTING_DISTANCE_SUPPLY_DROP 15.0

#define LOOTING_TIME_ITEMDROP 4.0
#define LOOTING_TIME_FRAGMENT 3.0
#define LOOTING_TIME_SUPPLYCHEST 5.0
#define LOOTING_TIME_ODDITY 0.5

#define MINPLAYERS_SPECIALSPAWN 6
#define DESPAWNTIME_SUPPLYFAUCET 300
#define DESPAWNTIME_SUPPLYDROP 300
#define DESPAWNTIME_SUPPLYCHEST 180.0
#define DESPAWNTIME_SUPPLYDROPLOOT 60.0

// Supply drop spots (#1042): each drop picks a fresh spot this far from the last few.
#define SUPPLYDROP_RECENT 4
#define SUPPLYDROP_APART 1024.0
#define SUPPLYDROP_CANDIDATES 8    // fresh spots asked from the finder per try
#define SUPPLYDROP_PATIENT_TRIES 4 // 15 s tries before the farthest spot is good enough
#define SPOTS_FAR 999999.0

#define HEALTH_SUPPLY_DROP 7000
#define HEALTH_VAULT 50000

#define SOUND_BEEP "player/cyoa_pda_beep8.wav"
#define SOUND_EXPLODE "misc/doomsday_missile_explosion.wav"

#define MDL_BADGEDROP "models/vgui/12v12_badge.mdl"
#define MDL_XPDROP "models/props_halloween/hwn_flask_vial.mdl"
#define MDL_CRUMPKIN "models/props_halloween/pumpkin_loot.mdl"
#define MDL_GOLD "models/props_mining/ingot001.mdl"

#define SUPPLY_RARITY_MYTHIC "FFD700"

/** Loot source of a floor pickup (economy.loot `source`). */
#define SOURCE_DEATH 0
#define SOURCE_SUPPLYDROP 1
#define SOURCE_SUPPLYCHEST 2
#define SOURCE_VAULT 3
#define SOURCE_FAUCET 4
#define SOURCE_DROP 5
#define SOURCE_TIMER 6
#define SOURCE_PINATA 7 // 1 gem or 200 XP a piece, from the Piñata's fixed total (#1770)
#define SOURCE_COUNT 8

char g_sSourceNames[SOURCE_COUNT][] =
{
	"death",
	"supplyDrop",
	"supplyChest",
	"vault",
	"faucet",
	"drop",
	"timer",
	"pinata"
};

/**
 * What every Piñata spills (#1770): always the same, never rolled. Same numbers
 * as packages/contracts/src/pinata.ts, which the shop shows: change both together.
 */
#define PINATA_GEMS 8
#define PINATA_GOLD 3
#define PINATA_BADGES 6

/** Holidays that change models (legacy g_bIsEventActive). */
#define HOLIDAY_NONE 0
#define HOLIDAY_APRILFOOLS 1
#define HOLIDAY_BIRTHDAY 2
#define HOLIDAY_HALLOWEEN 3
#define HOLIDAY_CHRISTMAS 4
#define HOLIDAY_COUNT 5

// Supply props (#925). Source does not scale a model's physics hull with
// modelscale, so no supply prop collides through its scaled model: a native-size
// invisible carrier (MDL_SUPPLY_CARRIER) falls, lands and stays upright, and the
// visible model on it gets a box of exactly its size (bounds × scale) that players
// walk into and shoot.
//
// One row per model: model, modelscale, and the model's own bounds at scale 1
// (model space, origin-relative; the vertex bounds of the model in the game's VPKs).
// The collision box is bounds × scale. Medkits and the gift box are square in
// plan: their bounds are the larger side on both axes.
enum struct SupplyModel
{
	char model[PLATFORM_MAX_PATH];
	char scale[8];
	float mins[3];
	float maxs[3];
}

/** The native-size physics carrier under every supply prop: a gift box, 20.6 × 20.6 × 21.2 units, that fits inside the smallest supply box. */
#define MDL_SUPPLY_CARRIER "models/items/tf_gift.mdl"
#define MDL_SUPPLY_COFFIN_ALT "models/props_manor/coffin_02.mdl" // Halloween chest variant, same size as coffin_01 (its row)
#define SUPPLY_CARRIER_BOTTOM -0.3
#define SUPPLY_CARRIER_HALF 10.3
#define SUPPLY_CARRIER_HEIGHT 21.2

// Supply drops (index = HOLIDAY_*).
SupplyModel g_SupplyDrop[HOLIDAY_COUNT];
// Supply chests (index = HOLIDAY_*). Halloween also picks coffin_02, which fits inside coffin_01's bounds.
SupplyModel g_SupplyChest[HOLIDAY_COUNT];
// Holiday gems (index = HOLIDAY_*; HOLIDAY_NONE picks one of g_sGemModels). A gem is a pickup: its box is where a player touches it, never smaller than the pickup's own.
SupplyModel g_GemHoliday[HOLIDAY_COUNT];
// The vault (admin spawn, no holiday model).
SupplyModel g_Vault;

char g_sGemModels[][] =
{
	"models/workshop/player/items/all_class/robotarm_iron/robotarm_iron_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_bronze/robotarm_bronze_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_silver/robotarm_silver_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_gold/robotarm_gold_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_platinum/robotarm_platinum_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_donator_rainbow/robotarm_donator_rainbow_gem.mdl",
	"models/workshop/player/items/all_class/robotarm_donator/robotarm_donator_gem.mdl"
};

char g_sLootModels[][] =
{
	"models/effects/bday_gib01.mdl",
	"models/effects/bday_gib02.mdl",
	"models/effects/bday_gib03.mdl",
	"models/effects/bday_gib04.mdl"
};
char g_sLootHalloweenModels[][] =
{
	"models/props_manor/gravestone_01.mdl",
	"models/props_manor/gravestone_02.mdl",
	"models/props_manor/gravestone_03.mdl",
	"models/props_manor/gravestone_04.mdl",
	"models/props_manor/gravestone_05.mdl",
	"models/props_manor/gravestone_06.mdl",
	"models/props_manor/gravestone_07.mdl",
	"models/props_manor/gravestone_08.mdl"
};
#define MDL_LOOT_APRILFOOLS "models/props_2fort/cow001_reference.mdl"

char g_sItemDropModels[][] =
{
	"models/props_junk/cardboard_box001a.mdl",
	"models/props_junk/cardboard_box001b.mdl",
	"models/props_junk/cardboard_box002a.mdl",
	"models/props_junk/cardboard_box002b.mdl",
	"models/props_junk/cardboard_box003a.mdl",
	"models/props_junk/cardboard_box003b.mdl",
	"models/props_junk/cardboard_box004a.mdl",
	"models/props_manor/cardboard_box_set_01.mdl",
	"models/props_manor/cardboard_box_set_02.mdl",
	"models/props_farm/box_cluster01.mdl",
	"models/props_farm/box_cluster02.mdl",
	"models/props_farm/box_cluster03.mdl",
	"models/props_forest/milk_crate.mdl",
	"models/props_soho/bottlecrate001.mdl",
	"models/items/357ammobox.mdl",
	"models/items/boxbuckshot.mdl",
	"models/items/boxmrounds.mdl",
	"models/items/boxsrounds.mdl"
};

// Faucet tiers (mirrors FAUCET_TIERS of the contract; the server rolls the tier).
#define FAUCET_TIER_COUNT 8
// Faucets (index = tier), rows in Supply_Tables.
SupplyModel g_Faucet[FAUCET_TIER_COUNT];
float g_flFaucetLootTime[FAUCET_TIER_COUNT] = { 7.5, 9.0, 11.0, 13.0, 15.0, 20.0, 25.0, 30.0 };

static void Supply_Row(SupplyModel row, const char[] model, const char[] scale, float minX, float minY, float minZ, float maxX, float maxY, float maxZ)
{
	strcopy(row.model, sizeof(row.model), model);
	strcopy(row.scale, sizeof(row.scale), scale);
	row.mins[0] = minX;
	row.mins[1] = minY;
	row.mins[2] = minZ;
	row.maxs[0] = maxX;
	row.maxs[1] = maxY;
	row.maxs[2] = maxZ;
}

/** The supply model tables (plugin start). */
void Supply_Tables()
{
	//         table                             model                                            scale   bounds at scale 1: mins                maxs
	Supply_Row(g_SupplyDrop[HOLIDAY_NONE],       "models/props_island/mannco_case_small.mdl",     "2.0",  -25.1, -23.7, -23.0,    24.4, 23.7, 23.0);
	Supply_Row(g_SupplyDrop[HOLIDAY_APRILFOOLS], "models/props_lakeside_event/bomb_temp.mdl",     "2.2",  -16.0, -16.0, -16.1,    16.2, 16.2, 25.0);
	Supply_Row(g_SupplyDrop[HOLIDAY_BIRTHDAY],   "models/items/medkit_large_bday.mdl",            "2.0",  -22.9, -22.9, 0.0,      22.9, 22.9, 35.2);
	Supply_Row(g_SupplyDrop[HOLIDAY_HALLOWEEN],  "models/props_halloween/jackolantern_01.mdl",    "3.0",  -24.3, -25.2, -0.1,     26.2, 25.4, 48.4);
	Supply_Row(g_SupplyDrop[HOLIDAY_CHRISTMAS],  "models/props_foliage/tree_pine_huge_snow.mdl",  "0.5",  -249.3, -227.7, 0.0,    239.3, 243.7, 774.0);

	Supply_Row(g_SupplyChest[HOLIDAY_NONE],       "models/props_island/mannco_case_large.mdl",    "1.0",  -24.8, -44.5, -23.0,    24.8, 44.5, 23.0);
	Supply_Row(g_SupplyChest[HOLIDAY_APRILFOOLS], "models/props_lakeside_event/bomb_temp.mdl",    "1.3",  -16.0, -16.0, -16.1,    16.2, 16.2, 25.0);
	Supply_Row(g_SupplyChest[HOLIDAY_BIRTHDAY],   "models/items/medkit_medium_bday.mdl",          "2.0",  -18.7, -18.7, 0.0,      18.7, 18.7, 29.2);
	Supply_Row(g_SupplyChest[HOLIDAY_HALLOWEEN],  "models/props_manor/coffin_01.mdl",             "1.0",  -62.6, -28.2, 0.0,      62.6, 28.2, 28.5);
	Supply_Row(g_SupplyChest[HOLIDAY_CHRISTMAS],  "models/items/tf_gift.mdl",                     "2.5",  -10.3, -10.3, -0.1,     10.3, 10.3, 20.7);

	Supply_Row(g_GemHoliday[HOLIDAY_NONE],       "",                                              "2.0",  0.0, 0.0, 0.0,          0.0, 0.0, 0.0);
	Supply_Row(g_GemHoliday[HOLIDAY_APRILFOOLS], "models/props_lakeside_event/bomb_temp.mdl",     "1.0",  -16.0, -16.0, -16.1,    16.2, 16.2, 25.0);
	Supply_Row(g_GemHoliday[HOLIDAY_BIRTHDAY],   "models/items/medkit_small_bday.mdl",            "1.5",  -6.8, -6.8, 0.0,        6.8, 6.8, 21.7);
	Supply_Row(g_GemHoliday[HOLIDAY_HALLOWEEN],  "models/props_halloween/jackolantern_01.mdl",    "1.0",  -24.3, -25.2, -0.1,     26.2, 25.4, 48.4);
	Supply_Row(g_GemHoliday[HOLIDAY_CHRISTMAS],  "models/items/tf_gift.mdl",                      "1.0",  -10.3, -10.3, -0.1,     10.3, 10.3, 20.7);

	Supply_Row(g_Vault,                          "models/props_island/small_yeti_container01.mdl", "1.2", -58.2, -42.0, 0.0,      53.4, 42.0, 98.9);

	Supply_Row(g_Faucet[0], "models/props_halloween/flask_tube.mdl",          "20.0", -1.2, -1.2, -7.4,   1.2, 1.2, 4.1);
	Supply_Row(g_Faucet[1], "models/props_halloween/flask_erlenmeyer.mdl",    "20.0", -3.5, -3.5, -6.1,   3.5, 3.5, 4.1);
	Supply_Row(g_Faucet[2], "models/props_halloween/flask_florence.mdl",      "20.0", -3.1, -3.1, -8.9,   3.1, 3.1, 4.1);
	Supply_Row(g_Faucet[3], "models/props_halloween/flask_vial.mdl",          "20.0", -3.6, -3.6, -8.3,   3.6, 3.6, 2.6);
	Supply_Row(g_Faucet[4], "models/props_halloween/flask_tub.mdl",           "20.0", -3.3, -3.3, -6.4,   3.3, 3.3, 4.1);
	Supply_Row(g_Faucet[5], "models/props_halloween/flask_bottle.mdl",        "15.0", -3.1, -3.1, -18.1,  3.1, 3.1, 4.1);
	Supply_Row(g_Faucet[6], "models/passtime/flasks/flask_bottle_red.mdl",    "15.0", -3.1, -3.1, -18.1,  3.1, 3.1, 4.1);
	Supply_Row(g_Faucet[7], "models/passtime/flasks/flask_bottle_yellow.mdl", "15.0", -3.1, -3.1, -18.1,  3.1, 3.1, 4.1);
}

char g_sOddityModels[][] =
{
	"models/player/items/demo/mighty_pirate.mdl",
	"models/workshop/weapons/c_models/c_invasion_bat/c_invasion_bat.mdl",
	"models/weapons/c_models/c_tw_eagle/c_tw_eagle.mdl",
	"models/props_forest/bird.mdl",
	"models/player/items/scout/yeti_hardhat.mdl",
	"models/props_gameplay/tape_wrap.mdl",
	"models/props_gameplay/foot_spray_can01.mdl",
	"models/props_gameplay/pill_bottle01.mdl",
	"models/props_gameplay/barbell.mdl",
	"models/props_gameplay/bottle001.mdl",
	"models/props_gameplay/orange_cone001.mdl",
	"models/props_granary/grain_sack.mdl",
	"models/props_2fort/fire_extinguisher.mdl",
	"models/props_2fort/lantern001.mdl",
	"models/props_2fort/lunchbag.mdl",
	"models/props_2fort/metalbucket001.mdl",
	"models/props_2fort/tire001.mdl",
	"models/props_farm/oilcan01.mdl",
	"models/props_farm/oilcan01b.mdl",
	"models/props_farm/oilcan02.mdl",
	"models/props_farm/paint_can001.mdl",
	"models/props_farm/paint_can002.mdl",
	"models/props_manor/bookpile_01.mdl",
	"models/props_manor/table_01.mdl",
	"models/props_manor/table_03.mdl",
	"models/props_sunshine/cafe_table001.mdl",
	"models/props_sunshine/cafe_chair001.mdl",
	"models/props_medieval/blacksmith_hammer.mdl",
	"models/props_mining/ingot001.mdl",
	"models/props_mvm/mvm_human_skull_collide.mdl",
	"models/props_sunshine/bell001.mdl",
	"models/props_swamp/trophy_bass.mdl",
	"models/props_2fort/mop_and_bucket.mdl",
	"models/player/items/soldier/soldier_officer.mdl"
};

// ---- library flags ----
bool g_bApi;
bool g_bLaw;
bool g_bEconomy;
bool g_bHud;

ConVar g_cvServerType;

// ---- looting state (per client) ----
int g_iPickupItem[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
float g_flPickupTime[MAXPLAYERS + 1];
int g_iLastButtons[MAXPLAYERS + 1];
bool g_bViewingDrop[MAXPLAYERS + 1];
bool g_bInSpawn[MAXPLAYERS + 1];
bool g_bThirdPerson[MAXPLAYERS + 1];
ArrayList g_hOddityPicked[MAXPLAYERS + 1];
Handle g_hPickupHud;

// ---- per-entity state (index → value; parents as entity references) ----
int g_iOutline[TITAN_ENTITY_SLOTS];      // outline → its owner prop (0 when not an outline)
int g_iOwnOutline[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... }; // prop → its outline, removed with it (#1042)
int g_iLootSource[TITAN_ENTITY_SLOTS];
int g_iSupplyDropParent[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... };
int g_iVaultParent[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... };
int g_iSupplyChestParent[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... };
int g_iSupplyFaucetParent[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... };
int g_iSupplyDropTimeleft[TITAN_ENTITY_SLOTS];
int g_iShotBox[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... };      // visible supply prop → its shot box
int g_iShotBoxOwner[TITAN_ENTITY_SLOTS] = { INVALID_ENT_REFERENCE, ... }; // shot box → its visible supply prop

// ---- saved spawn positions (refreshed every 30–40 s from random players) ----
float g_flPosSupplyDrop[3];
float g_flPosVault[3];
float g_flPosSupplyChest[3][3];
float g_flPosItemDrop[3][3];
float g_flPosFaucet[3];
float g_flPosOddity[7][3];

void Globals_Init()
{
	Supply_Tables();
	g_hPickupHud = CreateHudSynchronizer();
	for (int i = 1; i <= MaxClients; i++)
	{
		g_hOddityPicked[i] = new ArrayList();
	}
}

void Supply_SourceName(int source, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sSourceNames[source >= 0 && source < SOURCE_COUNT ? source : SOURCE_DEATH]);
}
