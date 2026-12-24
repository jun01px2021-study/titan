// titan-hunt: The Hunt in the game (titantf/titan#387). Staff start a hunt on
// the website; nine cards, one per class, each exist once. The website hides
// one card at a time on a server and owns every rule (apps/server/src/services/hunt):
// this plugin asks `GET /hunt` what is hidden here, puts the card on the map,
// says where it lies (`hunt.card.placed`, the clues of the hunt page) and names
// the player who walks into it (`hunt.card.claim`).
// Without a hunt it only asks, twice a minute while players are here: no
// entity, no hook, no search of the map.
//
// Modules (titan-hunt/*.sp): hunt_pure (rules without the game, tested by
// tests/test-titan-hunt.sp), globals, clue (which part of the map), claim (the
// two events and their answers), card (the card in the world), board (what the
// website says, and its news in chat).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/chat>
#include <titan/common/entity>
#include <titan/common/tf2>
#include <titan/events/presentation-gamemodes>
#include <titan/nopay>
#include <titan/spots>
#undef REQUIRE_PLUGIN
#include <titan/afk>
#include <titan/modes>
#define REQUIRE_PLUGIN

#include "titan-hunt/hunt_pure.sp"
#include "titan-hunt/globals.sp"
#include "titan-hunt/clue.sp"
#include "titan-hunt/claim.sp"
#include "titan-hunt/card.sp"
#include "titan-hunt/board.sp"

public Plugin myinfo =
{
	name = "Titan Hunt",
	author = "Titan",
	description = "The Hunt: nine class cards hidden on the servers, one at a time, for the first player who touches them",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	g_bApi = LibraryExists(TITAN_API_LIBRARY);
	CreateTimer(HUNT_POLL_SECONDS, Timer_Poll, _, TIMER_REPEAT);
}

public void OnMapStart()
{
	CreateTimer(HUNT_FIRST_SECONDS, Timer_Poll, _, TIMER_FLAG_NO_MAPCHANGE);
}

public void OnMapEnd()
{
	Board_MapEnd();
	Card_MapEnd();
}

public void OnPluginEnd()
{
	Card_Remove();
	TitanSpots_Cleanup(); // the spot finder's script entity
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = true;
	}
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		// Nobody can claim it now. The next answer of the website brings it back.
		g_bApi = false;
		Card_Remove();
	}
}

public void OnClientDisconnect(int client)
{
	Claim_ResetClient(client);
}

public Action Timer_Poll(Handle timer)
{
	Board_Poll();
	return Plugin_Continue;
}
