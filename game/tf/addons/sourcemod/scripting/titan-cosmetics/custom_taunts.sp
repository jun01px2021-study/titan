// titan-cosmetics: custom taunts (titantf/titan#1696), dances made by the
// community and sold in the shop as "Taunt" items. A player types the taunt's
// command (`!floss`) or picks it in `!taunt`. The rows are in
// custom_taunts_rows.sp, the look of the dance in custom_taunts_dance.sp.
//
// A player must own the item from the moment the shop sells it. Until then
// everyone can play the taunt, so there is no switch to set on the servers.
// `!floss` without the item says what it costs; `!taunt floss` and a pick in
// `!taunt` open its shop page (#1972).
//
// The models are not in git: game/server/setup-taunts.sh puts them on the server and players get them from the FastDL.
// Whoever can't be shown dancing, as a file is missing here or in their own game, does TF2's Kazotsky Kick instead
// (#1907). One log line per played, plain and refused taunt, with the player and the reason.

#include <titan/common/format>

/** Seconds after a map start until the status line: the shop list has loaded by then. */
#define CT_STATUS_DELAY 30.0
/** Start of a custom taunt's entry in the !taunt menu, before its row. */
#define CT_MENU_PREFIX "ct_"
#define CT_MENU_PREFIX_LEN 3

static bool s_bReady[CT_MAX];
/** The shop sold it at least once since the plugin started: owning it is needed from then on. */
static bool s_bSold[CT_MAX];

void CustomTaunts_Init()
{
	CustomTaunts_ReadRows();
	TauntDance_Init();
	RegConsoleCmd("sm_floss", Command_CustomTaunt, "Scout: dance the Floss (a shop item)");
	AddCommandListener(Command_InterceptTaunt, "sm_floss");
	for (int client = 1; client <= MaxClients; client++)
	{
		TauntOwned_Reset(client);
		if (IsClientInGame(client))
		{
			TauntViewers_Ask(client);
		}
	}
}

void CustomTaunts_OnClient(int client)
{
	TauntViewers_Ask(client);
}

void CustomTaunts_OnMapStart()
{
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		s_bReady[i] = CustomTaunts_Files(i, false) && PrecacheModel(g_sCtModel[i], true) > 0 && CustomTaunts_Files(i, true);
	}
	CreateTimer(CT_STATUS_DELAY, Timer_CustomTauntStatus, _, TIMER_FLAG_NO_MAPCHANGE);
}

/** All files of the taunt's model are on this server; `send` puts them in the downloads table. */
static bool CustomTaunts_Files(int taunt, bool send)
{
	static const char parts[][] = { ".mdl", ".vvd", ".dx90.vtx" };
	char path[PLATFORM_MAX_PATH];
	for (int i = 0; i < sizeof(parts); i++)
	{
		strcopy(path, sizeof(path), g_sCtModel[taunt]);
		ReplaceString(path, sizeof(path), parts[0], parts[i]);
		if (!FileExists(path, true))
		{
			return false;
		}
		if (send)
		{
			AddFileToDownloadsTable(path);
		}
	}
	return true;
}

/** One line for the server log: what can be played, and what can be bought. */
public Action Timer_CustomTauntStatus(Handle timer)
{
	int ready = 0;
	int sold = 0;
	int price;
	char itemRef[32];
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		ready += s_bReady[i] ? 1 : 0;
		sold += CustomTaunts_FindItem(i, itemRef, sizeof(itemRef), price) ? 1 : 0;
	}
	LogMessage("custom taunts: %d of %d ready, %d in the shop", ready, g_iCustomTaunts, sold);
	return Plugin_Stop;
}

void CustomTaunts_OnDisconnect(int client)
{
	TauntDance_Forget(client);
	TauntLoadout_Remove(client);
	TauntViewers_Forget(client);
	TauntOwned_Reset(client);
}

/** The plugin stops: nobody keeps a taunt's model. */
void CustomTaunts_StopAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			TauntDance_End(client);
		}
	}
}

public Action Command_CustomTaunt(int client, int args)
{
	char command[CT_SLUG_LEN + 4];
	GetCmdArg(0, command, sizeof(command));
	int taunt = CustomTaunts_BySlug(command[StrContains(command, "sm_", false) == 0 ? 3 : 0]);
	if (taunt != -1 && Cosmetics_IsHuman(client))
	{
		CustomTaunts_Try(client, taunt);
	}
	return Plugin_Handled;
}

/** !taunt lists this taunt for the class. */
bool CustomTaunts_Offered(int taunt, TFClassType class)
{
	return s_bReady[taunt] && g_eCtClass[taunt] == class;
}

/** The taunts of the player's class, at the top of !taunt. */
void CustomTaunts_AddToMenu(Menu menu, TFClassType class)
{
	char info[12], label[CT_NAME_LEN + 16];
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		if (CustomTaunts_Offered(i, class))
		{
			FormatEx(info, sizeof(info), CT_MENU_PREFIX ... "%d", i);
			FormatEx(label, sizeof(label), "%s (titan.tf)", g_sCtName[i]);
			menu.AddItem(info, label);
		}
	}
}

/** A pick in !taunt; false when it is not a custom taunt. */
bool CustomTaunts_OnMenu(int client, const char[] info)
{
	if (StrContains(info, CT_MENU_PREFIX) != 0)
	{
		return false;
	}
	int taunt = StringToInt(info[CT_MENU_PREFIX_LEN]);
	if (taunt >= 0 && taunt < g_iCustomTaunts && !CustomTaunts_OpenShop(client, taunt))
	{
		CustomTaunts_Try(client, taunt);
	}
	return true;
}

/** Opens the taunt's shop page for a player who has to buy it first; false when there is nothing to buy. */
bool CustomTaunts_OpenShop(int client, int taunt)
{
	char itemRef[32];
	int price;
	if (!TauntOwned_Known(client) || TauntOwned_Has(client, taunt)
		|| !CustomTaunts_FindItem(taunt, itemRef, sizeof(itemRef), price)
		|| GetFeatureStatus(FeatureType_Native, "TitanStore_InspectItem") != FeatureStatus_Available
		|| !TitanStore_InspectItem(client, itemRef))
	{
		return false;
	}
	LogMessage("custom taunts: shop page: \"%L\" %s", client, g_sCtSlug[taunt]);
	TauntOwned_Refresh(client);
	return true;
}

static void CustomTaunts_Try(int client, int taunt)
{
	if (!IsPlayerAlive(client) || TF2_IsPlayerInCondition(client, TFCond_Taunting))
	{
		return;
	}
	if (TF2_GetPlayerClass(client) != g_eCtClass[taunt])
	{
		Cosmetics_Reply(client, "The %s taunt is for the %s.", g_sCtName[taunt], g_sClassNames[g_eCtClass[taunt]]);
		CustomTaunts_LogRefused(client, taunt, "other class");
		return;
	}
	bool free;
	if (!CustomTaunts_MayUse(client, taunt, free))
	{
		return;
	}
	if (Titan_IsHidden(client) || SkinApply_ForeignModel(client))
	{
		Cosmetics_Reply(client, "You can't dance the %s while you look like someone else or are invisible.", g_sCtName[taunt]);
		CustomTaunts_LogRefused(client, taunt, "hidden or another model");
		return;
	}
	if (!s_bReady[taunt])
	{
		Cosmetics_Reply(client, "The %s taunt is not on this server yet, so you do the Kazotsky Kick.", g_sCtName[taunt]);
		Taunt_Execute(client, CT_BASE_TAUNT);
		CustomTaunts_LogPlain(client, taunt, "no model on this server");
		return;
	}
	if (!TauntViewers_Has(client))
	{
		Cosmetics_Reply(client, "Your game does not download files from servers, so you do the Kazotsky Kick. To dance the %s, choose \"Allow all custom files\" in TF2's multiplayer options and join again.", g_sCtName[taunt]);
		Taunt_Execute(client, CT_BASE_TAUNT);
		CustomTaunts_LogPlain(client, taunt, "their game does not fetch our files");
		return;
	}
	TauntDanceResult result = TauntDance_Start(client, g_sCtModel[taunt]);
	if (result == TauntDance_No)
	{
		CustomTaunts_LogRefused(client, taunt, "the game said no");
		return;
	}
	if (result == TauntDance_Plain)
	{
		CustomTaunts_LogPlain(client, taunt, "the model or a stand-in could not be put on");
		return;
	}
	char effect[CT_EFFECT_LEN], unusual[CT_EFFECT_LEN + 24];
	TauntOwned_Effect(client, taunt, effect, sizeof(effect));
	if (effect[0] != '\0')
	{
		TauntLoadout_Effect(client, effect);
		FormatEx(unusual, sizeof(unusual), ", Unusual effect %s", effect);
	}
	LogMessage("custom taunts: played: \"%L\" %s (%s%s)", client, g_sCtSlug[taunt], free ? "not in the shop yet" : "owned", unusual);
	if (!free)
	{
		// A trade of one copy for another keeps the number of taunts: the next dance has the new copy's effect.
		TauntOwned_Refresh(client);
	}
}

/** Owns it, or the shop does not sell it yet (`free`). Tells the player what it costs. */
static bool CustomTaunts_MayUse(int client, int taunt, bool &free)
{
	char itemRef[32], cost[24];
	int price;
	bool inShop = CustomTaunts_FindItem(taunt, itemRef, sizeof(itemRef), price);
	free = !inShop && !s_bSold[taunt];
	if (free || (TauntOwned_Known(client) && TauntOwned_Has(client, taunt)))
	{
		return true;
	}
	if (!TauntOwned_Known(client))
	{
		Cosmetics_Reply(client, "Your taunts are still loading. Try again in a moment.");
		CustomTaunts_LogRefused(client, taunt, "items not loaded");
	}
	else if (inShop)
	{
		Titan_FormatCredits(price, cost, sizeof(cost));
		Cosmetics_Reply(client, "You don't own the %s taunt. It costs %s in credits. Type !taunt %s to buy it.",
			g_sCtName[taunt], cost, g_sCtSlug[taunt]);
		CustomTaunts_LogRefused(client, taunt, "not owned");
	}
	else
	{
		Cosmetics_Reply(client, "You don't own the %s taunt, and the shop does not have it right now.", g_sCtName[taunt]);
		CustomTaunts_LogRefused(client, taunt, "not owned");
	}
	TauntOwned_Refresh(client);
	return false;
}

/** The shop sells it now: the item's id and its price in cents. */
static bool CustomTaunts_FindItem(int taunt, char[] itemRef, int maxlen, int &price)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanStore_FindItem") != FeatureStatus_Available
		|| !TitanStore_FindItem(CT_ITEM_TYPE, g_sCtSlug[taunt], itemRef, maxlen, price))
	{
		return false;
	}
	s_bSold[taunt] = true;
	return true;
}

/** They do the game's own taunt in place of ours. */
static void CustomTaunts_LogPlain(int client, int taunt, const char[] reason)
{
	LogMessage("custom taunts: plain: \"%L\" %s (%s)", client, g_sCtSlug[taunt], reason);
}

static void CustomTaunts_LogRefused(int client, int taunt, const char[] reason)
{
	LogMessage("custom taunts: refused: \"%L\" %s (%s)", client, g_sCtSlug[taunt], reason);
}
