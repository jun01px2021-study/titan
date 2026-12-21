// titan-cosmetics: skin tables (legacy titan/misc/skin.sp).
// The server allow-lists the same model paths (@hype/game-contract
// SKIN_MODELS_FREE / SKIN_MODELS_PLUS).
// Left out until they animate (titantf/titan#834): Yeti
// (models/player/items/taunts/yeti/yeti.mdl) and Civilian
// (models/player/civilian/civilian.mdl). Both are a mesh with no animation
// library (no $includemodel, 2 sequences), so a player wearing one T-poses.
// Every other model here includes the class (or its own) animations.

// legacy g_sSkinPaths without Civilian (24 entries)
char g_sSkinFree[][] =
{
	"models/bots/scout/bot_scout.mdl",
	"models/bots/soldier/bot_soldier.mdl",
	"models/bots/pyro/bot_pyro.mdl",
	"models/bots/demo/bot_demo.mdl",
	"models/bots/heavy/bot_heavy.mdl",
	"models/bots/engineer/bot_engineer.mdl",
	"models/bots/medic/bot_medic.mdl",
	"models/bots/sniper/bot_sniper.mdl",
	"models/bots/spy/bot_spy.mdl",
	"models/bots/scout_boss/bot_scout_boss.mdl",
	"models/bots/soldier_boss/bot_soldier_boss.mdl",
	"models/bots/pyro_boss/bot_pyro_boss.mdl",
	"models/bots/demo_boss/bot_demo_boss.mdl",
	"models/bots/heavy_boss/bot_heavy_boss.mdl",
	"models/bots/demo/bot_sentry_buster.mdl",
	"models/player/scout.mdl",
	"models/player/soldier.mdl",
	"models/player/pyro.mdl",
	"models/player/demo.mdl",
	"models/player/heavy.mdl",
	"models/player/engineer.mdl",
	"models/player/medic.mdl",
	"models/player/sniper.mdl",
	"models/player/spy.mdl"
};

// The class whose skeleton each free skin is built on (TFClassType: 1 Scout,
// 2 Sniper, 3 Soldier, 4 Demoman, 5 Medic, 6 Heavy, 7 Pyro, 8 Spy, 9 Engineer).
// Read from the model files (bone names against models/player/<class>.mdl,
// #716): each skin shares nearly all its bones with this class only, and the
// Sentry Buster is built on the Demoman. A free skin fits only this class: on
// another class its bones are stretched to the wrong body.
int g_iSkinFreeClass[] =
{
	1, 3, 7, 4, 6, 9, 5, 2, 8,
	1, 3, 7, 4, 6,
	4,
	1, 3, 7, 4, 6, 9, 5, 2, 8
};

// legacy g_sSkinNames without Civilian (24 entries)
char g_sSkinFreeNames[][] =
{
	"Robot Scout",
	"Robot Soldier",
	"Robot Pyro",
	"Robot Demoman",
	"Robot Heavy",
	"Robot Engineer",
	"Robot Medic",
	"Robot Sniper",
	"Robot Spy",
	"Robot Scout Boss",
	"Robot Soldier Boss",
	"Robot Pyro Boss",
	"Robot Demoman Boss",
	"Robot Heavy Boss",
	"Sentry Buster",
	"Scout",
	"Soldier",
	"Pyro",
	"Demoman",
	"Heavy",
	"Engineer",
	"Medic",
	"Sniper",
	"Spy"
};

// legacy g_sSkinPaths_Plus without Yeti (4 entries)
char g_sSkinPlus[][] =
{
	"models/bots/headless_hatman.mdl",
	"models/bots/merasmus/merasmus.mdl",
	"models/bots/skeleton_sniper/skeleton_sniper.mdl",
	"models/bots/skeleton_sniper_boss/skeleton_sniper_boss.mdl"
};

// legacy g_sSkinNames_Plus without Yeti (4 entries)
char g_sSkinPlusNames[][] =
{
	"Horseless Headless Horsemann",
	"Merasmus",
	"Skeleton",
	"Skeleton King"
};

// The class skeleton each Titan+ skin is built on, 0 for its own (the
// Horsemann). Merasmus and the skeletons carry the Sniper's bones. Titan+
// skins are whole characters with their own animations, so they fit every
// class: on their own class they merge onto its bones, elsewhere they become
// the player's model with that class's animations (the method before #716).
int g_iSkinPlusClass[] =
{
	0, 2, 2, 2
};
