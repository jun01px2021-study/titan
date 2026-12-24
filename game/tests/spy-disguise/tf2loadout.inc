// Added to titan-tf2loadout/fetch.sp on the test server only (spy-disguise.sh): an answer of the site.
static void Test_Item(char[] list, int maxlen, const char[] slot, int item, int skin, int unusual, int killstreak, int sheen, int killstreaker, int paint)
{
	Format(list, maxlen, "%s%s{\"slot\":\"%s\",\"defindex\":%d,\"skin\":%d,\"wear\":%d,\"unusual\":%d,\"australium\":false,\"festive\":false,\"killstreak\":%d,\"sheen\":%d,\"killstreaker\":%d,\"paint\":%d,\"paint2\":0,\"style\":-1,\"spells\":[]}",
		list, list[0] == '\0' ? "" : ",", slot, item, skin, skin != 0 ? 1 : 0, unusual, killstreak, sheen, killstreaker, paint);
}

public void Test_Look(int client, int look)
{
	char items[1400], text[1600];
	int cls = view_as<int>(TF2_GetPlayerClass(client));
	if (look == 1)
	{
		Test_Item(items, sizeof(items), "primary", 205, 102, 701, 3, 4, 2003, 0);
		Test_Item(items, sizeof(items), "cosmetic", 99, 0, 13, 0, 0, 0, 15185211);
		Test_Item(items, sizeof(items), "cosmetic", 121, 0, 0, 0, 0, 0, 0);
	}
	else if (look == 2)
	{
		Test_Item(items, sizeof(items), "melee", 194, 0, 0, 3, 2, 2005, 0);
		Test_Item(items, sizeof(items), "cosmetic", 55, 0, 17, 0, 0, 0, 8208497);
	}
	FormatEx(text, sizeof(text), "{\"enabled\":true,\"loadouts\":[{\"classType\":%d,\"slug\":\"test\",\"name\":\"Test\",\"items\":[%s]}]}", cls, items);
	JSONObject body = JSONObject.FromString(text);
	Fetch_Take(client, 200, body, "");
	delete body;
}
