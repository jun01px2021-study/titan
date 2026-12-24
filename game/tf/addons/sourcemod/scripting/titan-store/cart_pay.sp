// titan-store: paying for the cart (./cart.sp, titantf/titan#1953). The server
// charges once per event id and refuses a total above the one the player saw.

/** Items said in chat to everyone after a payment. */
#define CART_ANNOUNCED 3

// One payment in flight per player, by userid: a map change reconnects the same one.
static char s_sPayEvent[MAXPLAYERS + 1][80];
static int s_iPayUser[MAXPLAYERS + 1];
static float s_fPayStarted[MAXPLAYERS + 1];

/** This player's payment still waiting for its result. */
static bool Cart_PayInFlight(int client)
{
	return s_sPayEvent[client][0] != '\0' && s_iPayUser[client] == GetClientUserId(client)
		&& GetEngineTime() - s_fPayStarted[client] < PURCHASE_GUARD_SECONDS;
}

void Cart_Pay(int client, const char[] total)
{
	if (Cart_PayInFlight(client))
	{
		Titan_PrintToChat(client, "Your last payment is still being checked. Please wait for its result.");
		return;
	}
	if (!Store_RequireOnline(client))
	{
		return;
	}
	JSONObject payload = new JSONObject();
	payload.SetString("expectedTotalCents", total);
	bool queued = TitanAPI_EmitEx(client, TITAN_EV_STORE_CART_CHECKOUT, payload, TITAN_EV_STORE_CART_CHECKOUT_FLAGS,
		s_sPayEvent[client], sizeof(s_sPayEvent[]));
	delete payload;
	if (!queued)
	{
		s_sPayEvent[client][0] = '\0';
		Titan_PrintToChat(client, "Service temporarily unavailable. You were not charged.");
		return;
	}
	s_iPayUser[client] = GetClientUserId(client);
	s_fPayStarted[client] = GetEngineTime();
	Titan_ShowLoading(client, "Paying");
}

void Cart_OnPaid(const char[] eventId, const char[] steamId64, TitanEventStatus status, const char[] code, JSONObject result)
{
	int client = Store_ClientOf(steamId64);
	if (status == TitanEvent_Retry || client == 0)
	{
		return; // still queued; a player who left hears it on the next join (titan-api/wait.sp)
	}
	bool wanted = false;
	if (s_iPayUser[client] == GetClientUserId(client) && StrEqual(s_sPayEvent[client], eventId))
	{
		TitanPerf_Log("cart-pay", "api", s_fPayStarted[client]);
		s_sPayEvent[client][0] = '\0';
		wanted = Titan_HideLoading(client) && GetEngineTime() - s_fPayStarted[client] <= PURCHASE_LATE_SECONDS;
	}
	switch (status)
	{
		case TitanEvent_Applied, TitanEvent_Duplicate:
		{
			Cart_Paid(client, result);
			if (wanted)
			{
				Cart_Leave(client);
			}
		}
		case TitanEvent_Expired:
		{
			Titan_PrintToChat(client, "The server did not answer in time. Nothing was bought and you were not charged. You can try again.");
		}
		case TitanEvent_Offline, TitanEvent_Dropped:
		{
			Titan_PrintToChat(client, "Service temporarily unavailable. You were not charged.");
		}
		case TitanEvent_Rejected:
		{
			CartView view = Cart_SayRefused(client, eventId, steamId64, code);
			if (wanted)
			{
				Cart_Load(client, view);
			}
		}
	}
}

/** Says why nothing was charged; returns the screen to show next. */
static CartView Cart_SayRefused(int client, const char[] eventId, const char[] steamId64, const char[] code)
{
	if (StrEqual(code, "PRICE_CHANGED"))
	{
		Titan_PrintToChat(client, "The price of your cart changed. You were not charged. Please check the new total.");
		return CartView_Changed;
	}
	if (StrContains(code, "VOUCHER_") == 0)
	{
		Titan_PrintToChat(client, "Your voucher does not work any more. You were not charged. Please check the new total.");
		return CartView_Changed;
	}
	if (StrEqual(code, "INSUFFICIENT_FUNDS"))
	{
		Titan_PrintToChat(client, "You do not have enough credits. You were not charged.");
	}
	else if (StrEqual(code, "CART_EMPTY") || StrEqual(code, "CART_CHANGED"))
	{
		Titan_PrintToChat(client, "Your cart changed in the meantime. You were not charged. Please check it again.");
	}
	else if (StrEqual(code, "SALE_ENDED") || StrEqual(code, "NOT_PURCHASABLE"))
	{
		Titan_PrintToChat(client, "An item in your cart is no longer on sale. You were not charged. Please check your cart.");
	}
	else if (StrEqual(code, "SOLD_OUT"))
	{
		Titan_PrintToChat(client, "An item in your cart is sold out. You were not charged. Take it out to pay for the rest.");
	}
	else if (StrEqual(code, "PLUS_REQUIRED"))
	{
		Titan_PrintToChat(client, "An item in your cart is for Titan+ members. You were not charged.");
	}
	else if (StrEqual(code, "BUDGET_EXCEEDED"))
	{
		Titan_PrintToChat(client, "This server sold as much as it may for now. You were not charged. Try again in an hour, or pay on titan.tf.");
	}
	else if (StrEqual(code, "RATE_LIMITED"))
	{
		Titan_PrintToChat(client, "The shop is busy right now. You were not charged. Try again in a minute.");
	}
	else
	{
		LogMessage("Cart payment %s of %s refused: %s", eventId, steamId64, code);
		Titan_PrintToChat(client, "The payment did not go through. You were not charged. Try again in a minute, or pay on titan.tf.");
	}
	return CartView_List;
}

static void Cart_Paid(int client, JSONObject result)
{
	Store_Hud(client, 2.0, "Items Purchased.");
	if (result == null || !result.HasKey("items"))
	{
		Titan_PrintToChat(client, "Your cart is paid. The items are in your inventory (/inv).");
		TitanAPI_RefreshPlayer(client, "wallet");
		return;
	}
	char cents[CART_MONEY_LEN], total[40], balance[40];
	result.GetString("totalCents", cents, sizeof(cents));
	Titan_FormatBalance(cents, total, sizeof(total));
	result.GetString("balanceCents", cents, sizeof(cents));
	Titan_FormatBalance(cents, balance, sizeof(balance));
	if (strlen(cents) <= 9)
	{
		Purchase_PatchWallet(client, StringToInt(cents));
	}
	else
	{
		TitanAPI_RefreshPlayer(client, "wallet"); // more than a cell holds
	}
	int count = result.GetInt("count");
	Titan_PrintToChat(client, "You paid %s for %d item%s. Your balance is %s. Find them in your inventory (/inv).",
		total, count, count == 1 ? "" : "s", balance);

	JSONArray items = view_as<JSONArray>(result.Get("items"));
	char quality[24], name[96];
	for (int i = 0; i < items.Length && i < CART_ANNOUNCED; i++)
	{
		JSONObject item = view_as<JSONObject>(items.Get(i));
		item.GetString("quality", quality, sizeof(quality));
		item.GetString("name", name, sizeof(name));
		Store_PrintItemMessageAll(client, "purchased", quality, name, item.GetInt("n"));
		delete item;
	}
	delete items;
}
