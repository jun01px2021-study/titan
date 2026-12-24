// titan-farm: shared state. The last farm the server sent (status and seed
// bag) is kept per player so `!farm` opens from memory (#41); it is only a
// menu, every choice is checked again by the server. The copy belongs to a
// userid, so it survives a map change and is never shown to the next player
// in the slot.

#include <titan/weapon-rarity>

#define FARM_CROPS 6
#define FARM_ID_LEN 16
#define FARM_NAME_LEN 48
#define FARM_NOTICE_SEED_FOUND "farm.seedFound"
#define FARM_COLOR_SEED "\x0711C26D" // titan brand green (site --success), the found seed (#1342)
#define FARM_STAGE_LEN 16
#define FARM_BEDS_MAX 10           // beds kept per player; a farm has 5, land adds to them
#define FARM_FRESH_SECONDS 15.0    // a copy younger than this opens without a read behind it
#define FARM_FETCH_LIMIT 30.0      // a read without an answer after this is given up

/** One growing crop of the farm (FarmGameState `crops`). */
enum struct FarmCropView
{
	bool ripe;
	int bed;
	int progressPct;
	char name[FARM_NAME_LEN];
	char stage[FARM_STAGE_LEN];
}

/** The farm as the server last sent it (FarmGameState), at GetEngineTime() `at`. */
enum struct FarmView
{
	int userId;          // owner; 0 = nothing kept
	float at;
	bool stale;          // read again on the next open (a seed found outside the kept bag)
	bool canHarvest;     // any crop is ripe
	int beds;            // crops the farm grows at the same time
	int crops;           // crops growing (g_Crops)
	int drips;
	int dripCap;
	int dripSeconds;     // seconds one drip takes
	int nextDripIn;      // seconds at `at` (0 = full)
	int fullIn;          // seconds at `at`
	int weekPaidCents;
	int weekCapCents;
}

bool g_bApi;

bool g_Pending[MAXPLAYERS + 1];
float g_PendingAt[MAXPLAYERS + 1];          // GetEngineTime() of the action press (perf log)
char g_PendingText[MAXPLAYERS + 1][32];     // "Watering…" while the action is on its way
FarmView g_View[MAXPLAYERS + 1];
FarmCropView g_Crops[MAXPLAYERS + 1][FARM_BEDS_MAX]; // g_View[client].crops of them, in bed order
int g_Epoch[MAXPLAYERS + 1];                // bumped by every stored action result
bool g_Fetching[MAXPLAYERS + 1];
bool g_Waiting[MAXPLAYERS + 1];             // the player waits on the read (loading panel)
float g_FetchAt[MAXPLAYERS + 1];
int g_FetchEpoch[MAXPLAYERS + 1];
Menu g_FarmMenu[MAXPLAYERS + 1];            // the status menu on screen, null otherwise
bool g_Opened[MAXPLAYERS + 1];              // the first open of this connection is logged
int g_SeedCount[MAXPLAYERS + 1][FARM_CROPS];
char g_SeedId[MAXPLAYERS + 1][FARM_CROPS][FARM_ID_LEN];
char g_SeedName[MAXPLAYERS + 1][FARM_CROPS][FARM_NAME_LEN];

/** Requests in flight and the open menu; the kept farm stays with its userid. */
void Farm_ResetClient(int client)
{
	g_Pending[client] = false;
	g_Fetching[client] = false;
	g_Waiting[client] = false;
	g_FarmMenu[client] = null;
	g_Opened[client] = false;
}

/** True when a farm of this player (not of the slot's previous owner) is kept. */
bool Farm_HasView(int client)
{
	return g_View[client].userId != 0 && g_View[client].userId == GetClientUserId(client);
}

bool Farm_IsHuman(int client)
{
	return client > 0 && client <= MaxClients && IsClientInGame(client) && !IsFakeClient(client);
}

void Farm_Unavailable(int client)
{
	Titan_PrintToChat(client, "The farm is unavailable right now. Please try again later.");
}

/** Keep the seed bag of a farm state for the seed picker; true when it differs from the kept one. */
static bool Farm_StoreSeeds(int client, JSONObject state, bool forget)
{
	JSONArray seeds = view_as<JSONArray>(state.Get("seeds"));
	if (seeds == null)
	{
		return false;
	}
	bool changed = false;
	char id[FARM_ID_LEN];
	for (int i = 0; i < FARM_CROPS; i++)
	{
		int count = 0;
		id[0] = '\0';
		JSONObject seed = null;
		if (i < seeds.Length)
		{
			seed = view_as<JSONObject>(seeds.Get(i));
			count = seed.GetInt("count");
			seed.GetString("id", id, sizeof(id));
		}
		if (forget || count != g_SeedCount[client][i] || !StrEqual(id, g_SeedId[client][i]))
		{
			changed = true;
		}
		g_SeedCount[client][i] = count;
		strcopy(g_SeedId[client][i], FARM_ID_LEN, id);
		g_SeedName[client][i][0] = '\0';
		if (seed != null)
		{
			seed.GetString("name", g_SeedName[client][i], FARM_NAME_LEN);
			TitanAPI_SanitizeRemoteText(g_SeedName[client][i], FARM_NAME_LEN);
			delete seed;
		}
	}
	delete seeds;
	return changed;
}

/** Keep the growing crops of a farm state; true when they differ from the kept ones. */
static bool Farm_StoreCrops(int client, JSONArray crops, int count)
{
	bool changed = count != g_View[client].crops;
	for (int i = 0; i < count; i++)
	{
		JSONObject row = view_as<JSONObject>(crops.Get(i));
		FarmCropView crop;
		crop.bed = row.GetInt("bed");
		crop.ripe = row.GetBool("ripe");
		crop.progressPct = row.GetInt("progressPct");
		row.GetString("name", crop.name, sizeof(FarmCropView::name));
		row.GetString("stageName", crop.stage, sizeof(FarmCropView::stage));
		delete row;
		TitanAPI_SanitizeRemoteText(crop.name, sizeof(FarmCropView::name));
		TitanAPI_SanitizeRemoteText(crop.stage, sizeof(FarmCropView::stage));
		if (crop.bed != g_Crops[client][i].bed
			|| crop.ripe != g_Crops[client][i].ripe
			|| crop.progressPct != g_Crops[client][i].progressPct
			|| !StrEqual(crop.name, g_Crops[client][i].name)
			|| !StrEqual(crop.stage, g_Crops[client][i].stage))
		{
			changed = true;
		}
		g_Crops[client][i] = crop;
	}
	return changed;
}

/** A `farm.seedFound` notice: one more seed in the kept bag, or a read on the next open when the crop is not in it. */
void Farm_SeedFound(int client, const char[] cropId)
{
	if (!Farm_HasView(client))
	{
		return;
	}
	for (int i = 0; i < FARM_CROPS; i++)
	{
		if (cropId[0] != '\0' && StrEqual(g_SeedId[client][i], cropId))
		{
			g_SeedCount[client][i]++;
			return;
		}
	}
	g_View[client].stale = true;
}

/**
 * Drips, seconds to the next one and to full, aged from the kept state to now
 * (the server regenerates one drip every `dripSeconds` up to the cap).
 */
void Farm_AgedDrips(int client, int &drips, int &next, int &full)
{
	drips = g_View[client].drips;
	next = g_View[client].nextDripIn;
	full = g_View[client].fullIn;
	int cap = g_View[client].dripCap;
	if (next <= 0)
	{
		return;
	}
	int elapsed = RoundToFloor(GetEngineTime() - g_View[client].at);
	if (elapsed < next)
	{
		next -= elapsed;
		full = full > elapsed ? full - elapsed : 0;
		return;
	}
	int interval = g_View[client].dripSeconds > 0 ? g_View[client].dripSeconds : 1;
	int past = elapsed - next;
	drips += 1 + past / interval;
	if (drips >= cap)
	{
		drips = cap > g_View[client].drips ? cap : g_View[client].drips;
		next = 0;
		full = 0;
		return;
	}
	next = interval - past % interval;
	full = full > elapsed ? full - elapsed : next;
}

/**
 * Keep a farm state (a read, or the `state` of an action result). True when
 * what the menu shows differs from the kept copy (drips compared after aging).
 * An answer the server stored before farms had beds has no `crops`: it is
 * not kept, and the next open reads the farm again.
 */
bool Farm_StoreState(int client, JSONObject state)
{
	bool forget = !Farm_HasView(client);
	if (!state.HasKey("crops"))
	{
		g_View[client].stale = true;
		return false;
	}
	int agedDrips = 0, agedNext = 0, agedFull = 0;
	if (!forget)
	{
		Farm_AgedDrips(client, agedDrips, agedNext, agedFull);
	}
	FarmView view;
	view.userId = GetClientUserId(client);
	view.at = GetEngineTime();
	view.canHarvest = state.GetBool("canHarvest");
	view.beds = state.GetInt("beds");
	view.drips = state.GetInt("drips");
	view.dripCap = state.GetInt("dripCap");
	view.dripSeconds = state.GetInt("dripSeconds");
	view.nextDripIn = state.GetInt("nextDripIn");
	view.fullIn = state.GetInt("fullIn");
	view.weekPaidCents = state.GetInt("weekPaidCents");
	view.weekCapCents = state.GetInt("weekCapCents");
	JSONArray crops = view_as<JSONArray>(state.Get("crops"));
	view.crops = crops.Length < FARM_BEDS_MAX ? crops.Length : FARM_BEDS_MAX;
	bool cropsChanged = Farm_StoreCrops(client, crops, view.crops);
	delete crops;

	bool changed = forget
		|| cropsChanged
		|| view.canHarvest != g_View[client].canHarvest
		|| view.beds != g_View[client].beds
		|| view.drips != agedDrips
		|| view.dripCap != g_View[client].dripCap
		|| (view.nextDripIn <= 0) != (agedNext <= 0)
		|| view.weekPaidCents != g_View[client].weekPaidCents
		|| view.weekCapCents != g_View[client].weekCapCents;
	g_View[client] = view;
	if (Farm_StoreSeeds(client, state, forget))
	{
		changed = true;
	}
	return changed;
}
