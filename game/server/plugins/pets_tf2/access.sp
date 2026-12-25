// pets_tf2: the pets that pets.cfg keeps for staff (titantf/titan#1444, #2012). A pet is an item, the one in the
// player's Pet slot on titan.tf (item.sp). Only a staff pet is still picked in !pets and saved here (staff.sp), and it
// needs its admin flag. Another saved pet is from before #2012: its player has it as an item, or gets it within minutes
// of joining, so it is not shown.
// Titan+ opens looks, not pets (looks.sp, #366). It is the account's real status from titan-api (profile.plus), the one
// the other perks read. The admin flag alone counts only for staff, while the account is still loading, and on a server
// without titan-api.
// All of it is read in the menus, at every spawn and every 3 seconds, and kept here: PetThink asks every tick.

#define PLUS_FLAGS (ADMFLAG_CUSTOM4 | ADMFLAG_CUSTOM6) // the flags a plain Titan+ player gets

bool g_Api;                          // titan-api is loaded (lowperf.sp and food.sp read it too)
static bool g_Plus[MAXPLAYERS + 1];  // has Titan+, as last read
static bool g_Known[MAXPLAYERS + 1]; // g_Plus is the real status, not a guess while the account loads
static int g_Flags[MAXPLAYERS + 1];  // admin flags, as last read

public void OnAllPluginsLoaded()
{
	g_Api = LibraryExists(TITAN_API_LIBRARY);
	Item_ReadAll();
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
		g_Api = true;
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, TITAN_API_LIBRARY))
		g_Api = false;
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	Item_Read(client);
	Access_Check(client);
}

public void TitanAPI_OnPlayerSectionUpdated(int client, const char[] section)
{
	if (StrEqual(section, "profile"))
		Access_Check(client);
	else if (StrEqual(section, "settings"))
		LowPerf_Read(client);
	else if (StrEqual(section, "loadout"))
		Item_Read(client);
}

/** A new connection: nothing is known about the player yet. */
void Access_Reset(int client)
{
	g_Plus[client] = false;
	g_Known[client] = false;
	g_Flags[client] = 0;
}

/** Whether these pets.cfg flags keep a pet for staff. "t" was Titan+ and means nothing now (#2012). */
bool PetForStaff(int flags)
{
	return flags != 0 && (flags & ADMFLAG_CUSTOM6) == 0;
}

/** Whether the player may pick pet `type` (one that exists) in !pets, by the flags last read. */
bool PetAllowed(int client, int type)
{
	return g_Pet[type].staff && (g_Flags[client] & (g_Pet[type].flags | ADMFLAG_ROOT)) != 0;
}

/** Whether the player has Titan+, by the status last read. */
bool Access_Plus(int client)
{
	return g_Plus[client];
}

/** Whether that is the real status, not a guess while the account loads. */
bool Access_Known(int client)
{
	return g_Known[client];
}

/** The saved pet when the player may not have it now, else 0. A pet in the Pet slot is always theirs (#1608). */
int LockedPet(int client)
{
	int type = g_Type[client];
	return !Item_Filled(client) && Loan_Type(client) == 0 && PetExists(type) && !PetAllowed(client, type) ? type : 0;
}

/** Reads the player's status again, and puts a staff pet away when its owner is no staff any more. */
void Access_Check(int client)
{
	if (!IsClientInGame(client))
		return;
	Access_Read(client);
	LowPerf_Read(client);
	if (LockedPet(client) != 0 && PetEntity(client) != -1 && Copy_Type(client) == 0) // a copied pet is not theirs
		KillPet(client, true);
}

static void Access_Read(int client)
{
	g_Flags[client] = GetUserFlagBits(client);
	bool flag = (g_Flags[client] & (ADMFLAG_CUSTOM6 | ADMFLAG_ROOT)) != 0;
	if (!g_Api)
	{
		g_Known[client] = true;
		g_Plus[client] = flag;
		return;
	}
	bool active;
	if (!TitanAPI_IsPlayerLoaded(client) || !TitanAPI_GetBool(client, "profile.plus.active", active))
	{
		// Still loading: the flag, or what was read before. Nobody loses a look to a slow answer.
		g_Known[client] = false;
		g_Plus[client] = g_Plus[client] || flag;
		return;
	}
	// `active` is from the last load of the account, so Titan+ that ends while playing shows only in the date.
	int expires;
	if (active && TitanAPI_GetInt(client, "profile.plus.expiresAt", expires) && expires > 0 && expires <= TitanAPI_Now())
		active = false;
	g_Known[client] = true;
	g_Plus[client] = active || (flag && (g_Flags[client] & ~PLUS_FLAGS) != 0);
}
