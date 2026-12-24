// titan-seasonal: the pure part of the leaves, the rain, the fireflies, the mist, the
// dust and a theme's snow (weather_fall.sp, titantf/titan#1857): how much falls, how
// fast and how close.
// Included by titan-seasonal.sp and by tests/test-titan-seasonal.sp. Needs
// <sourcemod> and snowfall_pure.sp (SnowFlake_Most) first.
//
// What the client does with these numbers comes from Valve's public source
// (c_smokestack.cpp): every piece starts somewhere on a ring, falls straight down,
// drifts sideways and fades in and out over its way.

enum FallKind
{
	Fall_None = 0,
	Fall_Leaves,
	Fall_Rain,
	Fall_Fireflies,
	Fall_Mist,
	Fall_Dust,      // up to here in the order of a theme's air (themes_look.sp)
	Fall_Flakes,
	Fall_Count
}

#define FALL_MOST    400    // never more pieces of a kind around one player than this, at the normal amount
#define FALL_ALL     800    // ... and never more of all kinds together
#define FALL_WITH_SNOW 400  // ... or than this while TF2's own snowfall is on
#define FALL_CLEAR   150.0  // none comes closer to the eyes of a player who stands still

stock const char g_sFallNames[][] = { "none", "falling leaves", "rain", "fireflies", "mist", "dust", "snowflakes" };
// Small text files of our own, over pictures that TF2 ships; the snowflake is a file of TF2 itself.
stock const char g_sFallMaterial[][] = { "", "titan/themes/leaf.vmt", "titan/themes/rain.vmt", "titan/themes/firefly.vmt", "titan/themes/mist.vmt", "titan/themes/mist.vmt", "particle/snow.vmt" };
stock const char g_sFallPicture[][] = { "", "effects/workshop/mapleleaf01", "effects/workshop/crowcloud/rain_sprite", "particle/particle_glow_05", "particle/smokesprites0331", "particle/smokesprites0331", "" };
stock const char g_sFallTile[][] = { "", "", "center .5 .5 scale 4 1 rotate 0 translate 0 0", "", "", "", "" }; // four thin streaks in a piece of rain
stock const char g_sFallColor[][] = { "", "214 120 40", "170 185 200", "210 255 90", "165 175 190", "200 165 115", "255 255 255" };
stock const bool g_bFallGlows[] = { false, false, false, true, false, false, false };
stock const int g_iFallAlpha[] = { 0, 240, 90, 220, 26, 34, 150 };
stock const int g_iFallRate[] = { 0, 16, 500, 7, 4, 30, 30 }; // a second
stock const int g_iFallSpeed[] = { 0, 55, 900, 14, 10, 60, 60 }; // units a second
stock const int g_iFallLength[] = { 0, 330, 700, 140, 100, 200, 300 }; // units, then a piece is gone
stock const float g_flFallSpread[] = { 0.0, 420.0, 350.0, 450.0, 560.0, 780.0, 400.0 }; // the radius of the ring they start on
stock const float g_flFallDrift[] = { 0.0, 25.0, 170.0, 10.0, 14.0, 30.0, 25.0 }; // sideways, at most
stock const int g_iFallWind[] = { 0, 2, 0, 0, 0, 60, 0 }; // faster and faster to one side
stock const float g_flFallSize[] = { 0.0, 4.0, 30.0, 6.0, 90.0, 40.0, 0.7 }; // from the middle to the edge
stock const int g_iFallRoll[] = { 0, 90, 0, 0, 12, 25, 60 }; // degrees a second, at most; rain stays upright
stock const float g_flFallUp[] = { 0.0, 170.0, 300.0, 60.0, 20.0, 120.0, 170.0 }; // how far over the eyes they start

/** Pieces a second of this kind for an amount: 0 off, 1 light, 2 normal, 3 heavy. */
int Fall_Rate(FallKind kind, int amount)
{
	if (amount <= 0 || g_iFallRate[kind] == 0)
	{
		return 0;
	}
	int percent = amount == 1 ? 50 : amount == 2 ? 100 : kind == Fall_Rain ? 150 : 200;
	int rate = g_iFallRate[kind] * percent / 100;
	return rate < 1 ? 1 : rate;
}

/** The rates for these amounts; less of each when all of them together were more than `limit` pieces. */
void Fall_Rates(const int amounts[Fall_Count], int rates[Fall_Count], int limit)
{
	int all = 0;
	for (int i = 0; i < view_as<int>(Fall_Count); i++)
	{
		rates[i] = Fall_Rate(view_as<FallKind>(i), amounts[i]);
		all += rates[i] > 0 ? SnowFlake_Most(rates[i], g_iFallSpeed[i], g_iFallLength[i]) : 0;
	}
	for (int i = 0; all > limit && i < view_as<int>(Fall_Count); i++)
	{
		if (rates[i] > 0)
		{
			rates[i] = rates[i] * limit / all;
			rates[i] = rates[i] < 1 ? 1 : rates[i];
		}
	}
}

/** Pieces of this kind that can be alive around one player, at the normal amount. */
stock int Fall_Most(FallKind kind)
{
	return SnowFlake_Most(g_iFallRate[kind], g_iFallSpeed[kind], g_iFallLength[kind]);
}

/** The closest a piece can come to the eyes of a player who stands still, over its whole fall (for the test). */
stock float Fall_Nearest(FallKind kind)
{
	float nearest = g_flFallSpread[kind];
	for (int fallen = 0; fallen <= g_iFallLength[kind]; fallen += 5)
	{
		float time = float(fallen) / float(g_iFallSpeed[kind]);
		// The drift is along x and along y, so at most the root of 2 times as far.
		float side = g_flFallSpread[kind] - SNOWFLAKE_AHEAD - g_flFallDrift[kind] * 1.4143 * time
			- 0.5 * float(g_iFallWind[kind]) * time * time;
		float up = g_flFallUp[kind] - float(fallen);
		float far = SquareRoot((side > 0.0 ? side * side : 0.0) + up * up);
		nearest = far < nearest ? far : nearest;
	}
	return nearest;
}

/** The text of the material file of a kind. */
void Fall_MaterialText(FallKind kind, char[] text, int maxlen)
{
	char tile[96];
	if (g_sFallTile[kind][0] != '\0')
	{
		Format(tile, sizeof(tile), "\t\"$basetexturetransform\" \"%s\"\n", g_sFallTile[kind]);
	}
	Format(text, maxlen, "\"UnlitGeneric\"\n{\n\t\"$basetexture\" \"%s\"\n%s\t\"%s\" \"1\"\n\t\"$vertexcolor\" \"1\"\n\t\"$vertexalpha\" \"1\"\n}\n",
		g_sFallPicture[kind], tile, g_bFallGlows[kind] ? "$additive" : "$translucent");
}

/** A game with these settings fetches our materials ("all" and "nosounds" do); without them it would show checkers. */
bool Fall_Fetches(const char[] setting, const char[] value)
{
	if (StrEqual(setting, "cl_allowdownload", false))
	{
		return !StrEqual(value, "0");
	}
	return StrEqual(value, "all", false) || StrEqual(value, "nosounds", false);
}
