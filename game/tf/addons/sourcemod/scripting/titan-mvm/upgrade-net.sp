// titan-mvm: buying many MvM upgrades no longer disconnects a player (#900).
//
// "overflowed reliable buffer": the server drops a player when more than 288,000
// bytes of messages that must arrive wait for them. TF2 fills that on its own:
// - every buy gives the player all their weapons again (CUpgrades::PlayerPurchasingUpgrade
//   calls Regenerate), and that applies the upgrades they already own again;
// - every upgrade applied, new or again, tells every player on the server how much this
//   player has spent (CUpgrades::ReportUpgrade -> NotifyPlayerActiveUpgradeCosts),
//   about 15 bytes that must arrive;
// - every weapon also sends the player the whole list of upgrades they ever bought
//   (CPopulationManager::SendUpgradesToPlayer), one message per upgrade.
// So the traffic is buys x upgrades owned. With 30,000 cash both stay small. Without the
// cap, auto-upgrade buys 40 in one frame for a player who owns hundreds.
//
// Both messages carry a total, and the player's game keeps only the last one. So this
// module holds them back and sends one of each per player in the next frame. Nothing is
// lost, cash stays without a limit, and it covers the station, !upgrades, auto-upgrade,
// a refund and a class change alike.
//
// A full refund (the station's Refund button, the Change Class item) also goes over every step of
// every upgrade in the station's list for 8 slots, bought or not, and tells every player on the server
// about each one with cost 0: two messages, about 27 bytes. With the long Machine Attacks list that is
// about 130 KB for everybody, so three refunds at once could drop the whole team. Those messages add
// nothing to what a player's game counts, so they are not sent. On load it logs
//   titan-mvm: upgrade notices once per frame (#900)
//   titan-mvm: a full refund sends nothing per upgrade step (#900)
// and when a burst would have been large, at most every 10 seconds per player:
//   titan-mvm: upgrade burst account=... notices=9600 lists=280 free=0 kept_back_kb=141 (#900)
// Without the gamedata (tf2.titan.txt) it logs an error and TF2 sends everything.

#define UPNET_COST "CMannVsMachineStats::NotifyPlayerActiveUpgradeCosts"
#define UPNET_LIST "CPopulationManager::SendUpgradesToPlayer"
#define UPNET_EVENT "CMannVsMachineStats::PlayerEvent_Upgraded"
/** Bits of the two messages of one upgrade step. */
#define UPNET_EVENT_BITS 218
/** Bits of one spending notice: 96 of data and 25 of header. */
#define UPNET_NOTICE_BITS 121
/** Notices in one frame that are worth a log line (about 15 KB). */
#define UPNET_LOG_MIN 1000
#define UPNET_LOG_EVERY 10.0

static DynamicDetour s_hUpNetCost;
static DynamicDetour s_hUpNetList;
static DynamicDetour s_hUpNetEvent;
static Handle s_hUpNetCallCost;
static Handle s_hUpNetCallList;
static int s_iUpNetStats = INVALID_ENT_REFERENCE;    // the entity that sends the notice
static int s_iUpNetPop = INVALID_ENT_REFERENCE;      // the entity that sends the list
static int s_iUpNetSpent[MAXPLAYERS + 1];            // the last total held back
static int s_iUpNetNotices[MAXPLAYERS + 1];          // notices held back this frame
static int s_iUpNetLists[MAXPLAYERS + 1];            // lists held back this frame
static int s_iUpNetFree[MAXPLAYERS + 1];             // steps with cost 0 not sent this frame
static float s_fUpNetLogged[MAXPLAYERS + 1];
static bool s_bUpNetQueued;                          // a send is planned for the next frame
static bool s_bUpNetSending;                         // our own call: let TF2 send it

void UpgradeNet_Init()
{
	GameData conf = new GameData("tf2.titan");
	if (conf != null)
	{
		StartPrepSDKCall(SDKCall_Entity);
		PrepSDKCall_SetFromConf(conf, SDKConf_Signature, UPNET_COST);
		PrepSDKCall_AddParameter(SDKType_CBasePlayer, SDKPass_Pointer);
		PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
		s_hUpNetCallCost = EndPrepSDKCall();

		StartPrepSDKCall(SDKCall_Entity);
		PrepSDKCall_SetFromConf(conf, SDKConf_Signature, UPNET_LIST);
		PrepSDKCall_AddParameter(SDKType_CBasePlayer, SDKPass_Pointer);
		s_hUpNetCallList = EndPrepSDKCall();

		s_hUpNetCost = DynamicDetour.FromConf(conf, UPNET_COST);
		s_hUpNetList = DynamicDetour.FromConf(conf, UPNET_LIST);
		s_hUpNetEvent = DynamicDetour.FromConf(conf, UPNET_EVENT);
		delete conf;
	}
	if (s_hUpNetEvent != null && s_hUpNetEvent.Enable(Hook_Pre, UpgradeNet_OnEvent))
	{
		LogMessage("titan-mvm: a full refund sends nothing per upgrade step (#900)");
	}
	else
	{
		LogError("titan-mvm: a full refund is not limited (gamedata tf2.titan.txt): several at once can disconnect players (#900)");
	}
	// Hold a message back only when it can be sent later.
	bool cost = s_hUpNetCallCost != null && s_hUpNetCost != null && s_hUpNetCost.Enable(Hook_Pre, UpgradeNet_OnCost);
	bool list = s_hUpNetCallList != null && s_hUpNetList != null && s_hUpNetList.Enable(Hook_Pre, UpgradeNet_OnList);
	if (!cost || !list)
	{
		LogError("titan-mvm: upgrade notices not limited (notice %d, list %d; gamedata tf2.titan.txt): a big buy can disconnect players (#900)", cost, list);
		return;
	}
	LogMessage("titan-mvm: upgrade notices once per frame (#900)");
}

void UpgradeNet_OnDisconnect(int client)
{
	s_iUpNetNotices[client] = 0;
	s_iUpNetLists[client] = 0;
	s_iUpNetFree[client] = 0;
	s_fUpNetLogged[client] = 0.0;
}

/** The game time starts again with the map. */
void UpgradeNet_OnMapStart()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		UpgradeNet_OnDisconnect(client);
	}
}

public MRESReturn UpgradeNet_OnCost(int stats, DHookParam params)
{
	int client = params.Get(1);
	if (s_bUpNetSending || !UpgradeNet_IsHuman(client))
	{
		return MRES_Ignored;
	}
	s_iUpNetStats = EntIndexToEntRef(stats);
	s_iUpNetSpent[client] = params.Get(2);
	s_iUpNetNotices[client]++;
	UpgradeNet_Queue();
	return MRES_Supercede;
}

public MRESReturn UpgradeNet_OnList(int populator, DHookParam params)
{
	int client = params.Get(1);
	if (s_bUpNetSending || !UpgradeNet_IsHuman(client))
	{
		return MRES_Ignored;
	}
	s_iUpNetPop = EntIndexToEntRef(populator);
	s_iUpNetLists[client]++;
	UpgradeNet_Queue();
	return MRES_Supercede;
}

/** One upgrade step, bought or given back. Steps of a full refund have cost 0: nobody needs them. */
public MRESReturn UpgradeNet_OnEvent(int stats, DHookParam params)
{
	if ((params.Get(5) & 0xFFFF) != 0)
	{
		return MRES_Ignored;
	}
	int client = params.Get(1);
	if (UpgradeNet_IsHuman(client))
	{
		s_iUpNetFree[client]++;
	}
	return MRES_Supercede;
}

/** Our own change to what the player bought (autoupgrade-lost.sp): their game gets the list in the next frame. */
void UpgradeNet_List(int client, int populator)
{
	if (s_hUpNetCallList != null)
	{
		s_iUpNetPop = EntIndexToEntRef(populator);
		s_iUpNetLists[client]++;
		UpgradeNet_Queue();
	}
}

static bool UpgradeNet_IsHuman(int client)
{
	return client >= 1 && client <= MaxClients && IsClientInGame(client) && !IsFakeClient(client);
}

static void UpgradeNet_Queue()
{
	if (!s_bUpNetQueued)
	{
		s_bUpNetQueued = true;
		RequestFrame(UpgradeNet_Send);
	}
}

/** Sends the last total and the list of each player who had one held back. */
public void UpgradeNet_Send()
{
	s_bUpNetQueued = false;
	bool stats = IsValidEntity(s_iUpNetStats);
	bool populator = IsValidEntity(s_iUpNetPop);
	s_bUpNetSending = true;
	for (int client = 1; client <= MaxClients; client++)
	{
		int notices = s_iUpNetNotices[client];
		int lists = s_iUpNetLists[client];
		int free = s_iUpNetFree[client];
		s_iUpNetNotices[client] = 0;
		s_iUpNetLists[client] = 0;
		s_iUpNetFree[client] = 0;
		if ((notices == 0 && lists == 0) || !IsClientInGame(client))
		{
			continue;
		}
		if (notices > 0 && stats)
		{
			SDKCall(s_hUpNetCallCost, s_iUpNetStats, client, s_iUpNetSpent[client]);
		}
		if (lists > 0 && populator)
		{
			SDKCall(s_hUpNetCallList, s_iUpNetPop, client);
		}
		UpgradeNet_Log(client, notices, lists, free);
	}
	s_bUpNetSending = false;
}

static void UpgradeNet_Log(int client, int notices, int lists, int free)
{
	float now = GetGameTime();
	if (notices < UPNET_LOG_MIN || (s_fUpNetLogged[client] > 0.0 && now - s_fUpNetLogged[client] < UPNET_LOG_EVERY))
	{
		return;
	}
	s_fUpNetLogged[client] = now;
	LogMessage("titan-mvm: upgrade burst account=%d notices=%d lists=%d free=%d kept_back_kb=%d (#900)",
		GetSteamAccountID(client), notices, lists, free, ((notices - 1) * UPNET_NOTICE_BITS + free * UPNET_EVENT_BITS) / 8 / 1024);
}
