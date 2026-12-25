// titan-items: the sell-back panel (legacy titan/item/inventory/sell.sp). The
// price shown is the server's (`sellPriceCents`, 60 % of the shop price); the
// `items.sell` event carries it only as the expected payout, so a changed
// price is refused instead of paid. The shop does not buy back items above
// $5 000, gifts or EXP packs (server rule).

#define SELL_MAX_PRICE_CENTS 500000
/** Panel bytes below the description: spacers, "->3. Unfavourite it first to sell it" and the three controls. */
#define SELL_TAIL_BYTES 106

void Sell_Panel(int client)
{
	char title[512], typeName[64];
	TitanItems_TypeName(g_Selected[client].type, typeName, sizeof(typeName));
	Format(title, sizeof(title), "%s%s %s\n%s", g_Selected[client].favourite ? "★ " : "", g_Selected[client].quality, g_Selected[client].name, typeName);
	Titan_RemoveHexColors(title, sizeof(title));
	Titan_WrapText(title, title, sizeof(title));
	// The description wrapped at its own line breaks and the panel width
	// (#1104, #1257), cut after a word to what the panel has room for.
	char text[TITAN_PANEL_BYTES + 1];
	text[0] = '\0';
	Titan_WrapText(g_Selected[client].description, text, TITAN_PANEL_BYTES - (strlen(title) + 1) - SELL_TAIL_BYTES);

	Panel panel = new Panel();
	Titan_PanelTitle(panel, title);
	panel.DrawItem(" ", ITEMDRAW_SPACER);
	if (text[0] != '\0')
	{
		panel.DrawText(text);
	}
	panel.DrawItem(" ", ITEMDRAW_SPACER);
	char money[32];
	char line[64];
	// The price decides: `sellable` of a cached detail is still false after an unfavourite here.
	bool bought = g_Selected[client].sellPriceCents > 0;
	if (!bought)
	{
		strcopy(line, sizeof(line), "The shop does not buy this");
	}
	else if (g_Selected[client].favourite)
	{
		strcopy(line, sizeof(line), "Unfavourite it first to sell it");
	}
	else
	{
		Titan_FormatCredits(g_Selected[client].sellPriceCents, money, sizeof(money));
		Format(line, sizeof(line), "Sell for %s (60%%)", money);
	}
	panel.DrawItem(line, bought && !g_Selected[client].favourite ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	panel.DrawText(" ");
	if (g_Selected[client].priceCents > SELL_MAX_PRICE_CENTS)
	{
		PrintToChat(client, "%s The shop does not buy back items of this high value.", CHAT_TAG);
	}
	for (int i = 0; i < 4; i++)
	{
		panel.DrawItem(" ", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem("[<]", ITEMDRAW_CONTROL);
	panel.DrawItem("[>]", ITEMDRAW_DISABLED);
	panel.DrawItem("[Close]", ITEMDRAW_CONTROL);
	panel.Send(client, Sell_PanelHandler, MENU_TIME_FOREVER);
	delete panel;
}

public int Sell_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Items_IsHuman(client))
	{
		return 0;
	}
	if (key == 3)
	{
		if (g_Selected[client].favourite)
		{
			Items_Hud(client, true, "You cannot sell favourited items.");
			PrintToChat(client, "%s You cannot sell favourited items.", CHAT_TAG);
			Inspect_Open(client, g_Selected[client].inventoryId);
		}
		else
		{
			Items_Loading(client);
			Actions_Sell(client);
		}
	}
	else if (key == 8)
	{
		Inspect_Open(client, g_Selected[client].inventoryId);
	}
	return 0;
}
