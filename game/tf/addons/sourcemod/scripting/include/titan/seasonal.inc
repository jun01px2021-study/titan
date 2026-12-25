// Natives and forward of titan-seasonal (docs/game/ARCHITECTURE.md §10.1 "titan-seasonal").
// The Weather Machine consumable of titan-consumables (titantf/titan#1064)
// sets the weather (titan-seasonal/weather.sp) or a theme of the map (#330,
// titan-seasonal/themes_item.sp) for the rest of the map; its Fireworks Show
// (#1979) starts a minute of fireworks (titan-seasonal/fireworks_item.sp). The New
// Year show (titan-seasonal/newyear_show.sp) says when it starts and ends. The
// timed effects of the website's events (titan-seasonal/effects.sp, #381) are listed.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard calls
// with GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartWeather").
#if defined _titan_seasonal_included
 #endinput
#endif
#define _titan_seasonal_included

#include <titan/common/fireworks>

#define TITAN_SEASONAL_LIBRARY "titan-seasonal"

/**
 * True when a Weather Machine may set this weather now: it is one of the four
 * looks, it is not on already, the map has no weather of its own, no admin
 * set the weather of this map and New Year is not on.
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
 * The themes a Weather Machine offers, one after the other (#330): another sky,
 * light and fog. None of them makes players or robots hard to see.
 *
 * @param index     0 for the first
 * @param name      name for TitanSeasonal_CanStartTheme, "night"
 * @param nameLen   size of `name`, 16 is enough
 * @param title     name for people, "Night"
 * @param titleLen  size of `title`, 32 is enough
 * @return          false when there is no such theme: the list is over
 */
native bool TitanSeasonal_ItemTheme(int index, char[] name, int nameLen, char[] title, int titleLen);

/**
 * True when a Weather Machine may give this map that theme now: no admin chose
 * or saved a theme or a weather for it, and neither Christmas week nor New Year is on.
 *
 * @param name      a name from TitanSeasonal_ItemTheme
 */
native bool TitanSeasonal_CanStartTheme(const char[] name);

/**
 * Give this map a theme until it ends, or until an admin chooses another. False
 * when TitanSeasonal_CanStartTheme is false; the map then stays as it was.
 *
 * @param name      a name from TitanSeasonal_ItemTheme
 */
native bool TitanSeasonal_StartTheme(const char[] name);

/**
 * True while New Year is on (#1768): every server has the theme Twilight then, so
 * a Weather Machine can set nothing. False with `titan_newyear_night` 0.
 */
native bool TitanSeasonal_NewYearTheme();

/**
 * True in Christmas week (#1917): every server has the theme Twilight and snow then, so
 * a Weather Machine can set nothing. False with `titan_christmas_week` 0.
 */
native bool TitanSeasonal_ChristmasWeek();

/**
 * Whether the show of a Fireworks Show item (#1979) can start on this server now.
 *
 * @param wait      seconds left of the wait after the last item's show, 0 for none
 * @return          TitanFireworks_Ready, or the first thing in its way
 */
native TitanFireworks TitanSeasonal_CanStartFireworks(int &wait);

/**
 * Start it: TITAN_FIREWORKS_SECONDS of fireworks over the whole map, seen and
 * heard by everyone without Low Performance Mode. It touches no player.
 *
 * @param client    who launched it, for the log
 * @param wait      as in TitanSeasonal_CanStartFireworks
 * @return          TitanFireworks_Ready when it started; anything else: it did not
 */
native TitanFireworks TitanSeasonal_StartFireworks(int client, int &wait);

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

/**
 * The New Year show that is on now (#1540): for players who join during it and
 * plugins that load during it. False, with 0 and false in the parameters,
 * when none is; the countdown before midnight is not the show yet.
 *
 * @param midnight  unix time of the midnight the show is for
 * @param preview   true for `sm_newyear preview` and every test: it must not count for anything
 */
native bool TitanSeasonal_GetNewYearShow(int &midnight, bool &preview);

/**
 * The New Year midnight that passed at most `within` seconds ago (#1684), one of
 * the 27 round the world: for the contract that asks to be here for a show. No
 * test and no preview ever counts.
 *
 * @param within    seconds to look back, less than an hour
 * @return          unix time of that midnight, 0 for none or while `titan_newyear` is 0
 */
native int TitanSeasonal_NewYearPassed(int within);

/**
 * How strong a timed event effect is now (#381, #391, #392, #338): what a staff
 * event of titan.tf switches on for some hours, and the weekend's item boxes.
 *
 * @param kind      "supply", "allCrits", "armageddon", "bossFight" or "itemBoxes"
 * @return          percent of normal, 200 is twice as often; 0 when it does not
 *                  run now, or not on this map ("allCrits" and "bossFight" are
 *                  for Orange maps only)
 */
native int TitanSeasonal_EffectPercent(const char[] kind);

/**
 * The timed event effects of this server, running and up to 7 days ahead,
 * soonest first, one after the other. The ones for Orange maps are here on
 * every map.
 *
 * @param index     0 for the first
 * @param kind      kind as in TitanSeasonal_EffectPercent
 * @param kindLen   size of `kind`, 16 is enough
 * @param title     name of the event, safe to print
 * @param titleLen  size of `title`
 * @param percent   percent of normal while it runs
 * @param startsAt  unix time of its start
 * @param endsAt    unix time of its end
 * @return          false when the list is over
 */
native bool TitanSeasonal_EffectAt(int index, char[] kind, int kindLen, char[] title, int titleLen, int &percent, int &startsAt, int &endsAt);

/**
 * A New Year show started (at midnight, after its countdown) or ended. Called
 * once for each, whatever ended it: its time, an admin, `titan_newyear 0`, a map
 * change or an unload. After a map change or a reload the rest of the show
 * starts again, for the same `midnight`. The MvM victory show never calls it.
 *
 * @param running   true: it started; false: it ended
 * @param midnight  unix time of the midnight the show is for
 * @param preview   true for `sm_newyear preview` and every test: it must not count for anything
 */
forward void TitanSeasonal_OnNewYearShow(bool running, int midnight, bool preview);

/** True when this server and map may have zombies (not on Slender, TF2Ware and the like). */
native bool TitanSeasonal_CanSpawnZombies();

/**
 * Raise one zombie of the zombie horde (titan-seasonal/horde.sp) near a point,
 * fighting for a team (titantf/titan#887, #1252). Its own team cannot hurt it.
 * The caller picks a safe point and keeps the count in bounds.
 *
 * @param look      "merc", "ghost" or "robot"
 * @param pos       A safe point on the ground
 * @param team      2 (RED) or 3 (BLU)
 * @param health    Its health
 * @param life      Seconds until it goes away by itself
 * @return          Entity index, or 0 when none was made
 */
native int TitanSeasonal_SpawnZombie(const char[] look, const float pos[3], int team, int health, float life);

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
	MarkNativeAsOptional("TitanSeasonal_ItemTheme");
	MarkNativeAsOptional("TitanSeasonal_CanStartTheme");
	MarkNativeAsOptional("TitanSeasonal_StartTheme");
	MarkNativeAsOptional("TitanSeasonal_NewYearTheme");
	MarkNativeAsOptional("TitanSeasonal_ChristmasWeek");
	MarkNativeAsOptional("TitanSeasonal_CanStartFireworks");
	MarkNativeAsOptional("TitanSeasonal_StartFireworks");
	MarkNativeAsOptional("TitanSeasonal_SpawnMusic");
	MarkNativeAsOptional("TitanSeasonal_GetNewYearShow");
	MarkNativeAsOptional("TitanSeasonal_NewYearPassed");
	MarkNativeAsOptional("TitanSeasonal_EffectPercent");
	MarkNativeAsOptional("TitanSeasonal_EffectAt");
	MarkNativeAsOptional("TitanSeasonal_CanSpawnZombies");
	MarkNativeAsOptional("TitanSeasonal_SpawnZombie");
}
#endif
