// titan-seasonal: the show of a Fireworks Show item (titantf/titan#1979,
// titan-consumables/fireworks.sp): one minute over the whole map for everyone,
// with an opening and a finale, on every map with open sky. It is the New Year's
// show from the same engine (newyear_volley.sp, NYShow_Kind: a lighter one while
// an MvM wave runs) on the timer of fireworks.sp, so there is never a second one
// at the same time. Only looks and sound.
//
// It needs nobody on RED and goes on through a round end or a new wave. The New
// Year countdown (newyear_show.sp) and a won mission (fireworks_victory.sp) take
// over from it; a map change, an unload and `sm_fireworks_test stop` end it.
// The wait for the next one counts from its end and outlives the map.

#define FW_ITEM_TRIES      5       // looks for open sky this often before the map counts as closed

static int s_iFwItemStarted;
static int s_iFwItemReadyAt; // unix time this server can have the next one
static bool s_bFwItemSky;    // open sky was found on this map

void Fireworks_ItemMapStart()
{
	g_bFwItem = false;
	s_bFwItemSky = false;
}

/** Whether this map has open sky to fire into. */
static bool Fireworks_ItemSky()
{
	float pos[3], burstZ;
	for (int i = 0; i < FW_ITEM_TRIES && !s_bFwItemSky; i++)
	{
		s_bFwItemSky = Sky_LaunchSpot(pos, burstZ);
	}
	return s_bFwItemSky;
}

/** Whether a show can start now; `wait` gets the seconds left of the server's wait. */
static TitanFireworks Fireworks_ItemCheck(int &wait)
{
	wait = Fw_ItemWait(s_iFwItemReadyAt, GetTime());
	return Fw_ItemCheck(NYFx_Budget(NYShow_Kind()) > 0, NYShow_Busy() || NYNotice_Near(), g_iFwUntil != 0,
		wait, Fireworks_ItemSky(), Fireworks_EdictsUsed(), Fireworks_EdictLimit());
}

/** TitanSeasonal_CanStartFireworks (include/titan/seasonal.inc). */
public any Native_CanStartFireworks(Handle plugin, int numParams)
{
	int wait;
	TitanFireworks answer = Fireworks_ItemCheck(wait);
	SetNativeCellRef(1, wait);
	return answer;
}

/** TitanSeasonal_StartFireworks (include/titan/seasonal.inc). */
public any Native_StartFireworks(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	int wait;
	TitanFireworks answer = Fireworks_ItemCheck(wait);
	SetNativeCellRef(2, wait);
	if (answer != TitanFireworks_Ready)
	{
		return answer;
	}
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	g_bFwItem = true;
	s_iFwItemStarted = GetTime();
	s_iFwItemReadyAt = Fw_ItemReadyAt(s_iFwItemStarted + TITAN_FIREWORKS_SECONDS);
	Volley_Reset();
	NYFx_ResetNumbers(NYShow_Kind());
	LogMessage("fireworks: item show on %s by %L: %d s, at most %d particles alive for a player now, %d edicts in use (limit %d)",
		map, client, TITAN_FIREWORKS_SECONDS, NYFx_Budget(NYShow_Kind()), Fireworks_EdictsUsed(), Fireworks_EdictLimit());
	Fireworks_Run(s_iFwItemStarted + TITAN_FIREWORKS_SECONDS);
	return answer;
}

/** The next eighth of a second of an item's show. */
void Fireworks_ItemTick()
{
	NyStage stage = NY_StageAt(GetTime() - s_iFwItemStarted, TITAN_FIREWORKS_SECONDS);
	if (stage == NyStage_Over)
	{
		Fireworks_Stop("done");
		return;
	}
	Volley_Tick(NYShow_Kind(), stage);
}

/** An item's show ends (Fireworks_Stop): its log lines, and the wait counts from now. */
void Fireworks_ItemDone(const char[] how)
{
	int now = GetTime();
	s_iFwItemReadyAt = Fw_ItemReadyAt(now);
	NyShow show = NYShow_Kind();
	char rates[256], load[384], sky[448];
	NYFx_Rates(show, rates, sizeof(rates));
	NYFx_Load(show, load, sizeof(load));
	Skybox_Numbers(show, sky, sizeof(sky));
	LogMessage("fireworks: item show, %s, after %d s: %s; %s", how, now - s_iFwItemStarted, rates, load);
	LogMessage("fireworks: item show: %s", sky);
}
