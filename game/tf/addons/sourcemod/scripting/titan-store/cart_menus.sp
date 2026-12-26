// titan-store: the screens of !cart (./cart.sp): the list, one item, "Empty cart"
// and the confirm screen before paying. They draw the cart as last read.

/** Items named on the confirm screen. */
#define CART_CONFIRM_ITEMS 5

void Cart_Show(int client, CartView view)
{
	if (g_Cart[client].rows == null)
	{
		Cart_Load(client, view);
		return;
	}
	if (g_Cart[client].rows.Length == 0)
	{
		Titan_PrintToChat(client, "%t", "Cart empty");
		Menus_ShowMain(client);
		return;
	}
	CartRow row;
	if (view == CartView_Item && Cart_FindRow(client, row))
	{
		Cart_ShowItem(client, row);
	}
	else if ((view == CartView_Confirm || view == CartView_Changed) && g_Cart[client].count > 0 && !Cart_IsShort(client))
	{
		Cart_ShowConfirm(client, view == CartView_Changed);
	}
	else
	{
		Cart_ShowList(client);
	}
}

/** The balance does not cover the total. */
static bool Cart_IsShort(int client)
{
	return !StrEqual(g_Cart[client].missing, "0");
}

/** "Voucher Winter Sale: -$2.00", or why it takes nothing off; "" without a voucher. */
static void Cart_VoucherLine(int client, char[] out, int maxlen)
{
	out[0] = '\0';
	if (g_Cart[client].voucher[0] == '\0')
	{
		return;
	}
	char name[72];
	FormatEx(name, sizeof(name), FIT_NAME, g_Cart[client].voucher);
	if (g_Cart[client].voucherProblem[0] != '\0')
	{
		FormatEx(out, maxlen, "\n%T", "Cart voucher problem", client, name, g_Cart[client].voucherProblem);
		return;
	}
	char discount[40];
	Titan_FormatBalance(g_Cart[client].discount, discount, sizeof(discount));
	FormatEx(out, maxlen, "\n%T", "Cart voucher", client, name, discount);
}

static void Cart_ShowList(int client)
{
	char balance[40], total[40], missing[40], lack[96], voucher[160], line[224];
	Titan_FormatBalance(g_Cart[client].balance, balance, sizeof(balance));
	Titan_FormatBalance(g_Cart[client].total, total, sizeof(total));
	Cart_VoucherLine(client, voucher, sizeof(voucher));
	bool lacking = Cart_IsShort(client);
	if (lacking)
	{
		Titan_FormatBalance(g_Cart[client].missing, missing, sizeof(missing));
		FormatEx(lack, sizeof(lack), "\n%T", "Cart short", client, missing);
	}
	int count = g_Cart[client].count;
	Menu menu = new Menu(Cart_ListHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "%T\n%T\n%T%s%s", "Cart title", client, "Cart balance", client, balance,
		count == 1 ? "Cart sum one" : "Cart sum many", client, count, total, voucher, lack);
	if (count > 0)
	{
		FormatEx(line, sizeof(line), "%T", "Cart pay", client, total);
		menu.AddItem("pay", line, lacking ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	CartRow row;
	char info[8], price[40], name[136];
	for (int i = 0; i < g_Cart[client].rows.Length; i++)
	{
		g_Cart[client].rows.GetArray(i, row, sizeof(row));
		if (row.ended)
		{
			FormatEx(name, sizeof(name), FIT_NAME, row.name);
			FormatEx(line, sizeof(line), "%T", "Cart row ended", client, name, row.n);
		}
		else
		{
			Titan_FormatBalance(row.total, price, sizeof(price));
			Format(line, sizeof(line), FIT_NAME ... " x%d [%s]", row.name, row.n, price);
		}
		Format(info, sizeof(info), "i%d", i);
		menu.AddItem(info, line);
	}
	Store_AddItem(menu, client, "clear", "Cart clear");
	menu.ExitBackButton = g_Cart[client].from != CartFrom_Chat;
	Titan_FitMenu(menu, "store cart");
	if (g_Cart[client].page >= menu.ItemCount)
	{
		g_Cart[client].page = 0; // the cart got shorter since
	}
	menu.DisplayAt(client, g_Cart[client].page, MENU_TIME_FOREVER);
}

public int Cart_ListHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[8];
		menu.GetItem(param, info, sizeof(info));
		g_Cart[client].page = menu.Selection;
		if (StrEqual(info, "pay"))
		{
			Cart_Load(client, CartView_Confirm); // the prices of now
		}
		else if (StrEqual(info, "clear"))
		{
			Cart_AskClear(client);
		}
		else
		{
			int index = StringToInt(info[1]);
			CartRow row;
			if (g_Cart[client].rows == null || index >= g_Cart[client].rows.Length)
			{
				Cart_Load(client, CartView_List);
				return 0;
			}
			g_Cart[client].rows.GetArray(index, row, sizeof(row));
			strcopy(g_Cart[client].ref, sizeof(CartState::ref), row.ref);
			Cart_ShowItem(client, row);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Cart_Leave(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

static void Cart_ShowItem(int client, const CartRow row)
{
	Menu menu = new Menu(Cart_ItemHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	if (row.ended)
	{
		Titan_MenuTitle(menu, "%T\n" ... FIT_NAME ... " x%d\n%T", "Cart item title", client, row.name, row.n, "Cart item ended", client);
	}
	else
	{
		char unit[40], total[40];
		Titan_FormatBalance(row.unit, unit, sizeof(unit));
		Titan_FormatBalance(row.total, total, sizeof(total));
		Titan_MenuTitle(menu, "%T\n" ... FIT_NAME ... "\n%d x %s = %s", "Cart item title", client, row.name, row.n, unit, total);
	}
	bool full = g_Cart[client].count >= CART_MAX_UNITS;
	Store_AddItem(menu, client, "more", full ? "Cart item more full" : "Cart item more", row.ended || full ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	Store_AddItem(menu, client, "less", "Cart item less", row.ended || row.n <= 1 ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	Store_AddItem(menu, client, "remove", "Cart item remove");
	Store_AddItem(menu, client, "details", "Cart item details");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "store cart item");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Cart_ItemHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[16];
		menu.GetItem(param, info, sizeof(info));
		CartRow row;
		if (!Cart_FindRow(client, row))
		{
			Cart_Load(client, CartView_List);
		}
		else if (StrEqual(info, "more"))
		{
			Cart_SetQuantity(client, row.ref, row.n + 1);
		}
		else if (StrEqual(info, "less"))
		{
			Cart_SetQuantity(client, row.ref, row.n - 1);
		}
		else if (StrEqual(info, "remove"))
		{
			Cart_SetQuantity(client, row.ref, 0);
		}
		else
		{
			Inspect_Show(client, row.ref, true);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Cart_Show(client, CartView_List);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

static void Cart_AskClear(int client)
{
	g_Cart[client].ref[0] = '\0'; // no item screen after this change
	int count = 0;
	for (int i = 0; i < g_Cart[client].rows.Length; i++)
	{
		count += g_Cart[client].rows.Get(i, CartRow::n);
	}
	Menu menu = new Menu(Cart_ClearHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "%T\n%T", "Cart clear title", client, count == 1 ? "Cart clear ask one" : "Cart clear ask many", client, count);
	Store_AddItem(menu, client, "yes", "Cart clear yes");
	Store_AddItem(menu, client, "no", "Cart clear no");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Cart_ClearHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		if (param == 0)
		{
			JSONObject payload = new JSONObject();
			Cart_Change(client, TITAN_EV_STORE_CART_CLEAR, payload, TITAN_EV_STORE_CART_CLEAR_FLAGS);
			delete payload;
		}
		else
		{
			Cart_Show(client, CartView_List);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Cart_Show(client, CartView_List);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

static void Cart_ShowConfirm(int client, bool changed)
{
	char total[40], left[40], voucher[160], question[128], items[512];
	Titan_FormatBalance(g_Cart[client].total, total, sizeof(total));
	Titan_FormatBalance(g_Cart[client].left, left, sizeof(left));
	Cart_VoucherLine(client, voucher, sizeof(voucher));
	CartRow row;
	int named = 0;
	int units = 0;
	for (int i = 0; i < g_Cart[client].rows.Length && named < CART_CONFIRM_ITEMS; i++)
	{
		g_Cart[client].rows.GetArray(i, row, sizeof(row));
		if (!row.ended)
		{
			Format(items, sizeof(items), "%s\n" ... FIT_NAME ... " x%d", items, row.name, row.n);
			named++;
			units += row.n;
		}
	}
	if (units < g_Cart[client].count)
	{
		Format(items, sizeof(items), "%s\n%T", items, "Cart pay others", client, g_Cart[client].count - units);
	}
	Menu menu = new Menu(Cart_ConfirmHandler, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	if (changed)
	{
		FormatEx(question, sizeof(question), "\n%T", "Cart pay new price", client);
	}
	Titan_MenuTitle(menu, "%T%s%s\n%s\n%T\n%T", "Cart pay title", client, question, items, voucher,
		"Cart pay total", client, total, "Cart pay left", client, left);
	char line[128];
	FormatEx(line, sizeof(line), "%T", "Cart pay yes", client, total);
	menu.AddItem(g_Cart[client].total, line); // the total on this screen is the one that is paid
	Store_AddItem(menu, client, "", "Cart pay no");
	menu.ExitBackButton = true;
	Titan_FitMenu(menu, "store cart pay");
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Cart_ConfirmHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char total[CART_MONEY_LEN];
		menu.GetItem(param, total, sizeof(total));
		if (total[0] == '\0')
		{
			Cart_Show(client, CartView_List);
		}
		else
		{
			Cart_Pay(client, total);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Cart_Show(client, CartView_List);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}
