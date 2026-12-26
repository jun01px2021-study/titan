// titan-tf2loadout: the random slots of each player's loadouts (#2285), from the
// same answer as the loadouts (fetch.sp). The site sends all there is to pick
// from: the items with a look of their own, and the numbers of the plain ones
// once per kind of slot. The game picks (worn.sp).

/* The random slots of every class (Tf2Random). */
static ArrayList s_hRandom[MAXPLAYERS + 1];
/* Their items with a look (Tf2Item). */
static ArrayList s_hChoices[MAXPLAYERS + 1];
/* Every plain item of a kind of slot (Tf2Pool), and the numbers. */
static ArrayList s_hPools[MAXPLAYERS + 1];
static ArrayList s_hNumbers[MAXPLAYERS + 1];

void Fetch_StartRandom()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_hRandom[client] = new ArrayList(sizeof(Tf2Random));
		s_hChoices[client] = new ArrayList(sizeof(Tf2Item));
		s_hPools[client] = new ArrayList(sizeof(Tf2Pool));
		s_hNumbers[client] = new ArrayList();
	}
}

void Fetch_ClearRandom(int client)
{
	s_hRandom[client].Clear();
	s_hChoices[client].Clear();
	s_hPools[client].Clear();
	s_hNumbers[client].Clear();
}

/**
 * The random slots of one class's loadout. `numbers`: for each item of the answer its number in the player's items, -1
 * for one that can not be given. Returns their part of the signature.
 */
int Fetch_AddRandom(int client, int classType, JSONObject from, ArrayList numbers)
{
	// Not in the answer of a site from before #2285.
	if (!from.HasKey("random") || !from.HasKey("pools"))
	{
		return 0;
	}
	Fetch_AddPools(client, classType, from);
	int sum = 0;
	JSONArray slots = view_as<JSONArray>(from.Get("random"));
	for (int i = 0; i < slots.Length; i++)
	{
		JSONObject one = view_as<JSONObject>(slots.Get(i));
		sum += Fetch_AddSlot(client, classType, one, numbers);
		delete one;
	}
	delete slots;
	return sum;
}

static void Fetch_AddPools(int client, int classType, JSONObject from)
{
	JSONArray pools = view_as<JSONArray>(from.Get("pools"));
	for (int i = 0; i < pools.Length; i++)
	{
		JSONObject one = view_as<JSONObject>(pools.Get(i));
		char name[16];
		one.GetString("slot", name, sizeof(name));
		Tf2Pool pool;
		pool.classType = classType;
		pool.slot = Tf2L_SlotOf(name);
		pool.first = s_hNumbers[client].Length;
		JSONArray items = view_as<JSONArray>(one.Get("defindexes"));
		for (int n = 0; n < items.Length; n++)
		{
			s_hNumbers[client].Push(items.GetInt(n));
		}
		delete items;
		delete one;
		pool.items = s_hNumbers[client].Length - pool.first;
		s_hPools[client].PushArray(pool, sizeof(pool));
	}
	delete pools;
}

static int Fetch_AddSlot(int client, int classType, JSONObject from, ArrayList numbers)
{
	char name[16];
	from.GetString("slot", name, sizeof(name));
	Tf2Random slot;
	slot.classType = classType;
	slot.slot = Tf2L_SlotOf(name);
	slot.place = from.GetInt("place");
	if (Slots_Key(slot.slot, slot.place) == -1)
	{
		return 0;
	}
	slot.count = from.GetInt("count");
	slot.everything = from.GetBool("everything");
	slot.kept = from.GetBool("keptWeapon");
	int normal = from.GetInt("normal");
	slot.normal = normal >= 0 && normal < numbers.Length ? numbers.Get(normal) : -1;
	slot.first = s_hChoices[client].Length;
	int sum = 0;
	JSONArray items = view_as<JSONArray>(from.Get("items"));
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject one = view_as<JSONObject>(items.Get(i));
		Tf2Item item;
		item.classType = classType;
		if (Fetch_Item(one, item))
		{
			item.pick = one.GetInt("pick");
			item.place = slot.slot == Tf2Slot_Taunt ? slot.place : 0;
			Fetch_SeeItem(client, item);
			s_hChoices[client].PushArray(item, sizeof(item));
			sum += Tf2L_Sign(item);
		}
		delete one;
	}
	delete items;
	slot.items = s_hChoices[client].Length - slot.first;
	s_hRandom[client].PushArray(slot, sizeof(slot));
	return sum + Slots_Sign(slot);
}

/* ---------------------------------- reads --------------------------------- */

/** The random slots of every class: how many, and one of them. */
int Fetch_RandomCount(int client)
{
	return s_hRandom[client].Length;
}

void Fetch_GetRandom(int client, int i, Tf2Random slot)
{
	s_hRandom[client].GetArray(i, slot, sizeof(slot));
}

/** One of the items with a look a slot picks from (Tf2Random.first and .items). */
void Fetch_GetChoice(int client, int i, Tf2Item item)
{
	s_hChoices[client].GetArray(i, item, sizeof(item));
}

/** The same as a pick (Slots_Code). */
int Fetch_ChoiceCode(int client, int i)
{
	return Slots_Code(s_hChoices[client].Get(i, Tf2Item::pick), s_hChoices[client].Get(i, Tf2Item::australium));
}

/** The plain items this slot picks from; false when it has the player's selection only. */
bool Fetch_FindPool(int client, const Tf2Random slot, Tf2Pool pool)
{
	for (int i = 0; slot.everything && i < s_hPools[client].Length; i++)
	{
		s_hPools[client].GetArray(i, pool, sizeof(pool));
		if (pool.classType == slot.classType && pool.slot == slot.slot)
		{
			return true;
		}
	}
	pool.items = 0;
	return false;
}

int Fetch_PoolNumber(int client, int i)
{
	return s_hNumbers[client].Get(i);
}
