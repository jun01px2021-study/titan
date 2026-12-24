// pets_tf2: the cash perk of a pet that is an item (titantf/titan#1608). In MvM the pet brings its owner money that
// lies on the ground near it: every percent of the perk makes it reach further, and it brings one pile at a time.
// It adds no money. The game itself pays the pile out when it reaches the owner, as if they had walked over it.

#define CASH_EVERY 0.5   // seconds between two piles of one pet
#define CASH_REACH 100.0 // units around the pet, and for every percent of the perk
#define CASH_MORE  40.0
#define CASH_STILL 10.0  // a pile that moves faster than this is still falling

/** OnPluginStart. */
void Cash_Init()
{
	CreateTimer(CASH_EVERY, Timer_Cash, _, TIMER_REPEAT);
}

public Action Timer_Cash(Handle timer)
{
	if (!g_MvM)
		return Plugin_Continue;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (g_Item[i].filled && g_Item[i].cash > 0.0 && IsClientInGame(i) && IsPlayerAlive(i) && Copy_Type(i) == 0
			&& !PetUnseen(i) && !TitanAfk_Is(i))
			Cash_Bring(i);
	}
	return Plugin_Continue;
}

static void Cash_Bring(int client)
{
	int pet = PetEntity(client);
	if (pet == -1)
		return;
	float from[3], at[3];
	GetEntPropVector(pet, Prop_Data, "m_vecAbsOrigin", from);
	from[2] += 10.0;
	float reach = CASH_REACH + CASH_MORE * g_Item[client].cash;
	float best = reach * reach;
	int found = -1, pack = -1;
	while ((pack = FindEntityByClassname(pack, "item_currencypack*")) != -1)
	{
		if (!Cash_Lies(pack))
			continue;
		GetEntPropVector(pack, Prop_Data, "m_vecAbsOrigin", at);
		at[2] += 10.0;
		float away = GetVectorDistance(from, at, true);
		if (away >= best || !Acts_Clear(from, at))
			continue;
		best = away;
		found = pack;
	}
	if (found == -1)
		return;
	GetClientAbsOrigin(client, at);
	at[2] += 10.0;
	TeleportEntity(found, at, NULL_VECTOR, NULL_VECTOR);
}

/** Money that lies still and is not paid out yet (m_bDistributed: the team has it already). */
static bool Cash_Lies(int pack)
{
	if (!HasEntProp(pack, Prop_Send, "m_bDistributed") || GetEntProp(pack, Prop_Send, "m_bDistributed") != 0)
		return false;
	float speed[3];
	GetEntPropVector(pack, Prop_Data, "m_vecAbsVelocity", speed);
	return GetVectorLength(speed) < CASH_STILL;
}
