// A shop for game/tests/custom-taunts.sh (titantf/titan#1696): `store_sells 1` puts every Taunt on sale for $149.99.
// Never on a live server.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

bool g_bSells;

public Plugin myinfo = { name = "custom taunts test shop", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	RegPluginLibrary("titan-store");
	CreateNative("TitanStore_FindItem", Native_FindItem);
	return APLRes_Success;
}

public void OnPluginStart()
{
	RegServerCmd("store_sells", Command_Sells);
}

public Action Command_Sells(int args)
{
	g_bSells = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public any Native_FindItem(Handle plugin, int params)
{
	char type[16];
	GetNativeString(1, type, sizeof(type));
	if (!g_bSells || !StrEqual(type, "Taunt"))
	{
		return false;
	}
	SetNativeString(3, "4240", GetNativeCell(4));
	SetNativeCellRef(5, 14999);
	return true;
}
