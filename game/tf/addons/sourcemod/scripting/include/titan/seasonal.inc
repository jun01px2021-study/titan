// Natives of titan-seasonal (docs/game/ARCHITECTURE.md §10.1 "titan-seasonal").
// The Weather Machine consumable of titan-consumables (titantf/titan#1064)
// sets the weather (titan-seasonal/weather.sp) for the rest of the map.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard calls
// with GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartWeather").
#if defined _titan_seasonal_included
 #endinput
#endif
#define _titan_seasonal_included

#define TITAN_SEASONAL_LIBRARY "titan-seasonal"

/**
 * True when a Weather Machine may set this weather now: it is one of the four
 * looks, it is not on already, the map has no weather of its own and no admin
 * set the weather of this map.
 *
 * @param look      "snow", "ash", "fog" or "storm"
 */
native bool TitanSeasonal_CanStartWeather(const char[] look);

/**
 * Set the weather of this server until the map ends, any time of year. Players
 * who turned `snow` off do not see it. False when TitanSeasonal_CanStartWeather
 * is false or the weather could not be made; the old weather then stays.
 *
 * @param look      "snow", "ash", "fog" or "storm"
 */
native bool TitanSeasonal_StartWeather(const char[] look);

/**
 * The TF2 music for spawn rooms today (#162): a track that ships with the game,
 * the same one for the whole map. titan-effects plays it to players without
 * Spawn Music. False when no holiday with music is on, and on Slender Fortress.
 *
 * @param sound     path of the track, for the sound functions
 * @param soundLen  size of `sound`
 * @param title     name of the track
 * @param titleLen  size of `title`
 * @param intro     path of a short sound to play once with the start, or empty
 * @param introLen  size of `intro`
 */
native bool TitanSeasonal_SpawnMusic(char[] sound, int soundLen, char[] title, int titleLen, char[] intro, int introLen);

public SharedPlugin __pl_titan_seasonal =
{
	name = TITAN_SEASONAL_LIBRARY,
	file = "titan-seasonal.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_seasonal_SetNTVOptional()
{
	MarkNativeAsOptional("TitanSeasonal_CanStartWeather");
	MarkNativeAsOptional("TitanSeasonal_StartWeather");
	MarkNativeAsOptional("TitanSeasonal_SpawnMusic");
}
#endif
