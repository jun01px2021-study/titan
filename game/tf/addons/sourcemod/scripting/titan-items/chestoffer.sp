// titan-items: "Open your chest now?" (#141). titan-economy asks after the
// level-up panel's Continue, titan-supply after a supply chest or supply drop
// fragment (or a found chest) arrives, through TitanItems_OfferChest. Yes opens
// the backpack where the chest is, the same list !chests (or !si <name> for a
// fragment) shows, so it opens through the inventory's own inspect and Use;
// No closes. After a No (or a prompt left to close) the same item is not
// offered again for a minute, so the fragments of one supply drop ask once.

/** Seconds the prompt stays up before it closes by itself. */
#define CHEST_OFFER_SECONDS 20
/** Seconds the same item is not offered again after the prompt closed without Yes. */
#define CHEST_OFFER_QUIET 60.0

static bool g_bChestOfferShown[MAXPLAYERS + 1];
static char g_sChestOfferName[MAXPLAYERS + 1][ITEM_NAME_LEN];
static float g_flChestOfferClosedAt[MAXPLAYERS + 1];

public any Native_OfferChest(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	char name[ITEM_NAME_LEN];
	GetNativeString(2, name, sizeof(name));
	ChestOffer_Show(client, name);
	return 0;
}

static bool ChestOffer_IsFragment(const char[] name)
{
	return StrContains(name, "fragment", false) != -1;
}

void ChestOffer_Show(int client, const char[] name)
{
	if (!Items_IsHuman(client) || IsFakeClient(client) || name[0] == '\0' || g_bChestOfferShown[client])
	{
		return;
	}
	// Chests open only where the arcade is on (titan-store Use_Chest, !chests).
	if (!ChestOffer_IsFragment(name) && !TitanArcade_Shown(client))
	{
		return;
	}
	if (g_flChestOfferClosedAt[client] > 0.0 && GetEngineTime() - g_flChestOfferClosedAt[client] < CHEST_OFFER_QUIET
		&& StrEqual(g_sChestOfferName[client], name))
	{
		return;
	}
	g_flChestOfferClosedAt[client] = 0.0;
	strcopy(g_sChestOfferName[client], sizeof(g_sChestOfferName[]), name);
	Menu menu = new Menu(ChestOffer_Handler);
	menu.SetTitle("Open your %s now?\n \n", name);
	menu.AddItem("yes", "Yes, open it");
	menu.AddItem("no", "No");
	menu.ExitButton = false;
	if (menu.Display(client, CHEST_OFFER_SECONDS))
	{
		g_bChestOfferShown[client] = true;
	}
}

public int ChestOffer_Handler(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			g_bChestOfferShown[client] = false;
			char info[8];
			menu.GetItem(item, info, sizeof(info));
			if (StrEqual(info, "yes"))
			{
				ChestOffer_Open(client);
			}
			else
			{
				g_flChestOfferClosedAt[client] = GetEngineTime();
			}
		}
		case MenuAction_Cancel:
		{
			g_bChestOfferShown[client] = false;
			// A new player in the slot starts with no quiet period.
			g_flChestOfferClosedAt[client] = item == MenuCancel_Disconnected ? 0.0 : GetEngineTime();
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** The list the chest is in, as !chests or !si <name> opens it. */
static void ChestOffer_Open(int client)
{
	if (!Items_IsHuman(client))
	{
		return;
	}
	if (ChestOffer_IsFragment(g_sChestOfferName[client]))
	{
		Backpack_Open(client, View_Search, g_sChestOfferName[client]);
		return;
	}
	if (TitanArcade_CanPlay(client))
	{
		Backpack_Open(client, View_Chests, "");
	}
}
