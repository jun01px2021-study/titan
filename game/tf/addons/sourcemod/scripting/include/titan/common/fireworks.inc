// The numbers and answers of the Fireworks Show consumable (titantf/titan#1979),
// shared by titan-seasonal, which plays it, and titan-consumables, which sells
// it. The item's text on the website gives the same numbers
// (apps/server/src/services/inventory/fireworks-item.ts). No natives.
#if defined _titan_common_fireworks_included
 #endinput
#endif
#define _titan_common_fireworks_included

#define TITAN_FIREWORKS_SECONDS 60   // one show, its opening and its finale included
#define TITAN_FIREWORKS_WAIT 1800    // seconds after its end until this server can have the next one

/** Whether a show can start now, or the first thing in its way. */
enum TitanFireworks
{
	TitanFireworks_Ready = 0,
	TitanFireworks_Off,          // the effects are turned off on this server
	TitanFireworks_NewYear,      // the New Year countdown or show is on, or begins within the minute
	TitanFireworks_Running,      // another show is on: an item's, a won mission's or a test
	TitanFireworks_Wait,         // the last item's show ended less than TITAN_FIREWORKS_WAIT ago
	TitanFireworks_NoSky,        // the map has no open sky
	TitanFireworks_Full          // too many entities in use
}
