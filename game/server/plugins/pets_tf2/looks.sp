// pets_tf2: a pet that is an item shown as a player skin, at the size of a pet (titantf/titan#366). "Change Look" in
// !pets lists the skins of the skin menu that have a pet of their own in pets.cfg; the look then has the size, height
// and moves of that pet, and keeps the name, colour, size, effect, personality, hunger and perks of the player's own.
// The website keeps the choice and sends it with the Pet slot (`look`, item.sp), only while the player may use the
// skin: a Titan+ look goes away with Titan+ and comes back with it.

#define LOOK_WAIT  20.0 // seconds until a choice without an answer no longer blocks the next one
#define LOOKS_FREE 24   // so many of g_Looks are free, the others need Titan+

/** The numbers in pets.cfg, in the order of the skin menu: PET_LOOKS of packages/game-contract, free ones first. */
int g_Looks[] = {
	104, 105, 106, 107, 108, 109, 110, 111, 112, // robots
	113, 114, 115, 116, 117, 96, // giant robots, sentry buster
	46, 47, 48, 49, 50, 51, 52, 53, 54, // the nine classes
	92, 89, 118, 153, 55, 67, 86
};

static float s_PickedAt[MAXPLAYERS + 1]; // when the open choice was sent, 0 = none is open
static int s_Picked[MAXPLAYERS + 1];     // what it was: a number in pets.cfg, 0 = its own look

void Look_Reset(int client)
{
	s_PickedAt[client] = 0.0;
}

static bool Look_Allowed(int client, int n)
{
	return n < LOOKS_FREE || Access_Plus(client);
}

void ShowLooks(int client, int first = 0)
{
	if (!Item_Filled(client)) // the slot was emptied while the menu was open
	{
		ShowMain(client);
		return;
	}
	Access_Check(client);
	int species = g_Item[client].species, now = Item_Shown(client);
	char name[NAME_LEN], info[8], text[NAME_LEN + 16];
	Pet_Name(client, name, sizeof name);
	Menu menu = new Menu(Looks_Handler);
	menu.ExitBackButton = true;
	menu.SetTitle("Animal Shelter - Change Look\n%s\nLooks like: %s\n \n", name,
		now == 0 || now == species ? "itself" : g_Pet[now].name);
	RoleMenu_Label(text, sizeof text, "Its own look", GROUP_FREE, true, now == 0 || now == species);
	menu.AddItem("-1", text);
	for (int n = 0; n < sizeof g_Looks; n++)
	{
		int type = g_Looks[n];
		if (!PetExists(type) || type == species)
			continue;
		IntToString(n, info, sizeof info);
		// A locked look can be chosen: the answer says how to get Titan+.
		RoleMenu_Label(text, sizeof text, g_Pet[type].name, GROUP_PLUS, Look_Allowed(client, n), type == now);
		menu.AddItem(info, text);
	}
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

public int Looks_Handler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
		delete menu;
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
		ShowMain(client);
	else if (action == MenuAction_Select)
	{
		char info[8];
		menu.GetItem(item, info, sizeof info);
		int position = GetMenuSelectionPosition();
		Look_Pick(client, StringToInt(info));
		ShowLooks(client, position);
	}
	return 0;
}

/** Sends the choice of g_Looks[n], or -1 for the pet's own look. The pet changes when the Pet slot is read again. */
static void Look_Pick(int client, int n)
{
	Access_Check(client); // Titan+ may have ended while the menu was open
	int type = n < 0 ? 0 : g_Looks[n];
	if (!Item_Filled(client) || (type > 0 && !PetExists(type))) // pets.cfg was read again while the menu was open
		return;
	if (type > 0 && !Look_Allowed(client, n))
	{
		RoleMenu_Refuse(client, g_Pet[type].name, "look", GROUP_PLUS, Access_Known(client));
		return;
	}
	if (s_PickedAt[client] > 0.0 && GetEngineTime() - s_PickedAt[client] < LOOK_WAIT)
	{
		PrintToChat(client, TITAN_TAG ... "One moment, please.");
		return;
	}
	char model[PLATFORM_MAX_PATH]; // "" = its own look
	if (type > 0)
		strcopy(model, sizeof model, g_Pet[type].model);
	JSONObject payload = new JSONObject();
	payload.SetString("kind", "petLook");
	payload.SetString("value", model);
	s_PickedAt[client] = 0.0; // offline titan-api answers at once: Look_OnResult then leaves the word to the line below
	bool sent = g_Api && TitanAPI_EmitWithCallback(client, TITAN_EV_COSMETICS_SET, payload,
		TitanEmit_Immediate | TitanEmit_FailIfOffline, Look_OnResult, GetClientUserId(client));
	delete payload;
	if (!sent)
	{
		PrintToChat(client, TITAN_TAG ... "That did not work right now. Please try again in a moment.");
		return;
	}
	s_PickedAt[client] = GetEngineTime();
	s_Picked[client] = type;
}

public void Look_OnResult(TitanEventStatus status, const char[] eventId, const char[] code, JSONObject result, any userid)
{
	int client = GetClientOfUserId(userid);
	if (status == TitanEvent_Retry || client == 0 || !IsClientInGame(client) || s_PickedAt[client] == 0.0)
		return;
	int type = s_Picked[client];
	s_PickedAt[client] = 0.0;
	TitanAPI_RefreshPlayer(client, "loadout"); // the look comes with the slot
	if (status != TitanEvent_Applied && status != TitanEvent_Duplicate)
		return; // titan-cosmetics tells the player why: it answers every refused cosmetics.set
	LogMessage("[pets] look: %N, %d (%s)", client, type, PetExists(type) ? g_Pet[type].name : "its own");
	if (PetExists(type))
		PrintToChat(client, TITAN_TAG ... "Your pet now looks like this: %s.", g_Pet[type].name);
	else
		PrintToChat(client, TITAN_TAG ... "Your pet has its own look again.");
}
