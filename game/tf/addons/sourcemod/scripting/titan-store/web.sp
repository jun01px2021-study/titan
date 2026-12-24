// titan-store: the website pages its menus open (the shop, the cart). Their
// base URL is the `titan_store_web_url` cvar. The chat commands of website
// pages are in titan-players/pages.sp (titantf/titan#1852).

#include <titan/site>

void Web_Open(int client, const char[] title, const char[] path)
{
	char url[256];
	Store_WebUrl(path, url, sizeof(url));
	Titan_ShowSite(client, title, url);
}
