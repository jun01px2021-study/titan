// pets_tf2: a pet lent by another plugin until the map ends (the Mini Monoculus of titan-consumables,
// titantf/titan#935). It is out in place of the player's own pet, in the plain look of its species: no name, mood,
// effect, title, dye or breed of theirs. Their own pet is not touched and is back on the next map.
// It is a pet like any other: it follows, hides with a cloak and goes away with its owner. A disguise copies it.
// Natives: include/titan/pets.inc. A loan needs no Titan+, so only plugins of ours may give one.

static int s_Loan[MAXPLAYERS + 1]; // number in pets.cfg, 0 = none

/** The pet the player has on loan, or 0. */
int Loan_Type(int client)
{
	return PetExists(s_Loan[client]) ? s_Loan[client] : 0;
}

/** The pet that is out is the one saved in !pets: no disguise, no item in the Pet slot and no loan. */
bool Loan_OwnShown(int client)
{
	return Copy_Type(client) == 0 && !Item_Filled(client) && Loan_Type(client) == 0;
}

void Loan_Natives()
{
	CreateNative("TitanPets_CanLend", Native_CanLend);
	CreateNative("TitanPets_Lend", Native_Lend);
	CreateNative("TitanPets_Lent", Native_Lent);
}

/** A new connection. */
void Loan_Reset(int client)
{
	s_Loan[client] = 0;
}

/** A new map. */
void Loan_ClearAll()
{
	for (int i = 1; i <= MaxClients; i++)
		s_Loan[i] = 0;
}

public any Native_CanLend(Handle plugin, int params)
{
	return PetExists(GetNativeCell(1));
}

public any Native_Lend(Handle plugin, int params)
{
	int client = GetNativeCell(1), type = GetNativeCell(2);
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || !PetExists(type))
		return false;
	s_Loan[client] = type;
	LogMessage("[pets] %N has pet %d (%s) on loan until the map ends", client, type, g_Pet[type].name);
	if (Copy_Type(client) != 0) // the pet that is out belongs to a disguise; this one comes after it
		return true;
	KillPet(client, false);
	if (IsPlayerAlive(client) && GetClientTeam(client) >= 2)
		SpawnPet(client);
	return true;
}

public any Native_Lent(Handle plugin, int params)
{
	int client = GetNativeCell(1);
	return client < 1 || client > MaxClients ? 0 : Loan_Type(client);
}
