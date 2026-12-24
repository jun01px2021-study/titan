// titan-plus: the props of the trail gun (trailgun.sp, #376).

#define TRAILGUN_TABLE_ROOM 256         // free places kept in the model table for the map and other plugins

/** Models that ship with TF2 (tf2_misc) and have a collision model: a physics prop needs one. */
static const char s_TrailGunModels[][] =
{
	// Balls and Halloween
	"models/props_gameplay/ball001.mdl",
	"models/player/items/scout/soccer_ball.mdl",
	"models/passtime/ball/passtime_ball.mdl",
	"models/passtime/ball/passtime_ball_halloween.mdl",
	"models/props_halloween/hwn_kart_ball01.mdl",
	"models/items/crystal_ball_pickup.mdl",
	"models/weapons/w_models/w_baseball.mdl",
	"models/weapons/w_models/w_cannonball.mdl",
	"models/props_halloween/pumpkin_01.mdl",
	"models/props_halloween/pumpkin_02.mdl",
	"models/props_halloween/pumpkin_03.mdl",
	"models/props_halloween/jackolantern_01.mdl",
	"models/props_halloween/jackolantern_02.mdl",
	"models/props_mvm/mvm_human_skull_collide.mdl",
	// Toys, food and drinks
	"models/items/target_duck.mdl",
	"models/items/banana/banana.mdl",
	"models/player/gibs/gibs_burger.mdl",
	"models/player/gibs/gibs_can.mdl",
	"models/weapons/c_models/c_bread/c_bread_baguette.mdl",
	"models/weapons/c_models/c_bread/c_bread_burnt.mdl",
	"models/weapons/c_models/c_bread/c_bread_cinnamon.mdl",
	"models/props_gameplay/bottle001.mdl",
	"models/props_2fort/milkjug001.mdl",
	"models/props_2fort/lunchbag.mdl",
	"models/props_2fort/thermos.mdl",
	"models/props_2fort/coffeepot.mdl",
	"models/props_trainyard/beer_keg001.mdl",
	"models/props_forest/milk_crate.mdl",
	// Things that lie around on the maps
	"models/props_gameplay/orange_cone001.mdl",
	"models/player/items/soldier/bucket.mdl",
	"models/props_2fort/metalbucket001.mdl",
	"models/props_2fort/hardhat001.mdl",
	"models/props_2fort/horseshoe001.mdl",
	"models/props_2fort/hubcap.mdl",
	"models/props_2fort/tire001.mdl",
	"models/props_2fort/telephone001.mdl",
	"models/props_2fort/fire_extinguisher.mdl",
	"models/props_2fort/lantern001.mdl",
	"models/props_2fort/wastebasket01.mdl",
	"models/props_farm/paint_can001.mdl",
	"models/props_farm/oilcan01.mdl",
	"models/props_frontline/flowerpot.mdl",
	"models/props_spytech/tv001.mdl",
	"models/props_spytech/terminal_chair.mdl",
	"models/props_spytech/computer_low.mdl",
	"models/props_soho/trashbag001.mdl",
	"models/props_swamp/trophy_bass.mdl"
};

/** The models of the list that are in the model table of this map. */
static int s_iReady[sizeof(s_TrailGunModels)];
static int s_iReadyCount;
static bool s_bPrecached;

/** The model table of the last map is gone. */
void TrailGun_ForgetModels()
{
	s_bPrecached = false;
	s_iReadyCount = 0;
}

/** Once per map, and only where the trail gun runs. A model is left out when the table is nearly full. */
void TrailGun_Precache()
{
	if (s_bPrecached)
	{
		return;
	}
	s_bPrecached = true;
	s_iReadyCount = 0;
	int table = FindStringTable("modelprecache");
	for (int i = 0; i < sizeof(s_TrailGunModels); i++)
	{
		if (!IsModelPrecached(s_TrailGunModels[i]))
		{
			if (table != INVALID_STRING_TABLE
				&& GetStringTableNumStrings(table) + TRAILGUN_TABLE_ROOM >= GetStringTableMaxStrings(table))
			{
				continue;
			}
			if (PrecacheModel(s_TrailGunModels[i]) == 0)
			{
				continue;
			}
		}
		s_iReady[s_iReadyCount++] = i;
	}
}

/** A random prop of this map; false when none could be precached. */
bool TrailGun_RandomModel(char[] model, int maxlen)
{
	if (s_iReadyCount == 0)
	{
		return false;
	}
	return strcopy(model, maxlen, s_TrailGunModels[s_iReady[GetRandomInt(0, s_iReadyCount - 1)]]) > 0;
}
