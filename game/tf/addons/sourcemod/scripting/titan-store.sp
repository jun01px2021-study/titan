// titan-store — in-game item shop, item use and web hand-offs
// (docs/game/ARCHITECTURE.md §10.1 "titan-store", §13 "store").
//
// Replaces the legacy titan/item/shop/* (shop, search, inspect, purchase,
// cart), titan/item/type/misc.sp + misc/** (chests, supply fragments, gift
// cards, Titan+ gift, EXP packs, refund, mystery bundle, backpack expander) and
// the shop / web commands of titan/item/function/command.sp.
//
// No SQL: the catalog comes from `GET /catalog` (cached by titan-api, paged,
// delta by `since` when the bootstrap `catalog.rev` moves) and is filtered and
// sorted in memory. Every value change is a server-decided event
// (`store.purchase`, `store.cart.*`, `store.use`); effects are shown from
// TitanAPI_OnEventResult only, never before `applied`.
//
// Modules (titan-store/*.sp): globals, catalog, categories (Browse Shop, the
// website shop's list), menus, inspect, purchase, cart (!cart, #1953: cart,
// cart_menus, cart_pay), bought ("Open it now" after buying, #2029), use (chest animation +
// results; also answers titan-items' inventory "Use" button,
// TitanItems_OnItemUse), web (MOTD hand-offs), natives.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#undef REQUIRE_PLUGIN
#include <titan/chat>
#define REQUIRE_PLUGIN
#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/hudplace>
#include <titan/common/stocks>
#include <titan/common/loading>
#include <titan/common/fit>
#include <titan/search>
#include <titan/perf>
#include <titan/events/store>
#include <titan/chests>
#undef REQUIRE_PLUGIN
#include <titan/items>
#define REQUIRE_PLUGIN

#include "titan-store/globals.sp"
#include "titan-store/catalog.sp"
#include "titan-store/categories.sp"
#include "titan-store/menus.sp"
#include "titan-store/menus_search.sp"
#include "titan-store/inspect.sp"
#include "titan-store/purchase.sp"
#include "titan-store/cart.sp"
#include "titan-store/cart_menus.sp"
#include "titan-store/cart_pay.sp"
#include "titan-store/use.sp"
#include "titan-store/bought.sp"
#include "titan-store/reveal.sp"
#include "titan-store/web.sp"
#include "titan-store/natives.sp"

public Plugin myinfo =
{
	name = "Titan Store",
	author = "Titan",
	description = "In-game item shop, item use and web hand-offs (server-authoritative)",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	Natives_Register();
	RegPluginLibrary(TITAN_STORE_LIBRARY);
	return APLRes_Success;
}

public void OnPluginStart()
{
	Globals_Init();
	Catalog_Init();
	Menus_Init();
	Cart_Init();
	Use_Init();
	LogMessage("titan-store: menu sweep, search by typing, open what you bought, a refused purchase keeps the item open (#2029)");

	g_bApi = LibraryExists(TITAN_API_LIBRARY);
	if (g_bApi)
	{
		Catalog_Sync();
	}
}

public void OnPluginEnd()
{
	Use_Cleanup();
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = true;
		Catalog_Sync();
	}
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
	{
		g_bApi = false;
	}
}

public void OnMapStart()
{
	Use_OnMapStart();
	// Server-wide, in the background: the first !shop of the map is served from memory.
	Catalog_Sync();
}

public void OnClientDisconnect(int client)
{
	Globals_ResetClient(client);
	Use_ResetClient(client);
	Bought_ResetClient(client);
	Inspect_ResetClient(client);
	Cart_ResetClient(client);
}

public void TitanAPI_OnBootstrap()
{
	Catalog_Sync();
}

public void TitanAPI_OnEventResult(const char[] eventId, const char[] type, const char[] steamId64,
                                   TitanEventStatus status, const char[] code, JSONObject result)
{
	if (StrEqual(type, TITAN_EV_STORE_PURCHASE))
	{
		Purchase_OnResult(eventId, steamId64, status, code, result);
	}
	else if (StrEqual(type, TITAN_EV_STORE_CART_ADD))
	{
		Purchase_OnCartResult(steamId64, status, code, result);
	}
	else if (StrEqual(type, TITAN_EV_STORE_CART_SET) || StrEqual(type, TITAN_EV_STORE_CART_CLEAR))
	{
		Cart_OnChanged(eventId, steamId64, status, code);
	}
	else if (StrEqual(type, TITAN_EV_STORE_CART_CHECKOUT))
	{
		Cart_OnPaid(eventId, steamId64, status, code, result);
	}
	else if (StrEqual(type, TITAN_EV_STORE_USE))
	{
		Use_OnResult(eventId, steamId64, status, code, result);
	}
}
