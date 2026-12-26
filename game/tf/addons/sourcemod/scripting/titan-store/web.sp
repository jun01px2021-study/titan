// titan-store: the website pages its menus open (the shop, the cart). Their
// base URL is the `titan_store_web_url` cvar. The chat commands of website
// pages are in titan-players/pages.sp (titantf/titan#1852).

#include <titan/site>

void Web_Open(int client, const char[] phrase, const char[] path)
{
	char url[256], title[64];
	Store_WebUrl(path, url, sizeof(url));
	FormatEx(title, sizeof(title), "%T", phrase, client);
	Titan_ShowSite(client, title, url);
}
