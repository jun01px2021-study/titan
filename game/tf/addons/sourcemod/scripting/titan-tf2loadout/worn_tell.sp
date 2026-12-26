// titan-tf2loadout: who hears what the random slots (#2285) gave: the server's
// log once per life, and titan.tf, which shows it on the slots of the loadout
// page. A player who dies a lot sends one event per WORN_EVERY at most, with the
// newest picks.

#define WORN_EVERY 10.0

static Handle s_hTell[MAXPLAYERS + 1];
static float s_flTold[MAXPLAYERS + 1] = { -WORN_EVERY, ... };

/** `mapEnd`: SourceMod ends the timer itself. */
void Worn_ForgetTell(int client, bool mapEnd = false)
{
	if (mapEnd)
	{
		s_hTell[client] = null;
	}
	delete s_hTell[client];
	s_flTold[client] = -WORN_EVERY;
}

/** The player has their items: the log says what the random slots gave, no name or SteamID. */
void Worn_Tell(int client, const Tf2Loadout loadout)
{
	Worn_SeeMelee(client);
	if (!Worn_TakeNew(client))
	{
		return;
	}
	char list[GIVE_LOG], className[16];
	int count = Fetch_RandomCount(client);
	for (int i = 0; i < count; i++)
	{
		Tf2Random slot;
		Tf2Item item;
		Fetch_GetRandom(client, i, slot);
		if (slot.classType != loadout.classType)
		{
			continue;
		}
		char name[24], what[64];
		Slots_Name(slot.slot, slot.place, name, sizeof(name));
		if (Worn_Picked(client, slot, item))
		{
			Worn_ItemName(item, what, sizeof(what));
			Format(what, sizeof(what), "%s (%d)", what, item.defindex);
		}
		else
		{
			strcopy(what, sizeof(what), "no random item");
		}
		int length = strlen(list);
		FormatEx(list[length], sizeof(list) - length, "%s%s %s of %d", length > 0 ? ", " : "", name, what, slot.count);
	}
	if (list[0] == '\0')
	{
		return;
	}
	Titan_ClassName(view_as<TFClassType>(loadout.classType), className, sizeof(className));
	LogMessage("TF2 loadout %s random (%s): %s", loadout.slug, className, list);
	if (s_hTell[client] == null)
	{
		float wait = s_flTold[client] + WORN_EVERY - GetGameTime();
		s_hTell[client] = CreateTimer(wait > 0.1 ? wait : 0.1, Worn_TellSite, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Worn_TellSite(Handle timer, any userId)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (s_hTell[i] == timer)
		{
			s_hTell[i] = null;
		}
	}
	int client = GetClientOfUserId(userId);
	Tf2Loadout loadout;
	if (!Tf2L_IsHuman(client) || !g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Emit") != FeatureStatus_Available
		|| !Fetch_Loadout(client, view_as<int>(TF2_GetPlayerClass(client)), loadout))
	{
		return Plugin_Stop;
	}
	static const char names[][] = {
		"", "primary", "secondary", "melee", "pda", "pda2", "building", "cosmetic", "taunt"
	};
	s_flTold[client] = GetGameTime();
	JSONArray items = new JSONArray();
	int count = Fetch_RandomCount(client);
	for (int i = 0; i < count; i++)
	{
		Tf2Random slot;
		Fetch_GetRandom(client, i, slot);
		int code = Worn_PickOf(client, slot);
		if (slot.classType != loadout.classType || code == 0)
		{
			continue;
		}
		JSONObject row = new JSONObject();
		row.SetBool("australium", Slots_CodeGold(code));
		row.SetInt("pick", Slots_CodePick(code));
		row.SetInt("place", slot.place);
		row.SetString("slot", names[view_as<int>(slot.slot)]);
		items.Push(row);
		delete row;
	}
	JSONObject payload = new JSONObject();
	payload.SetInt("classType", loadout.classType);
	payload.Set("items", items);
	payload.SetString("slug", loadout.slug);
	TitanAPI_Emit(client, TITAN_EV_ITEMS_LOADOUT_WORN, payload, TITAN_EV_ITEMS_LOADOUT_WORN_FLAGS);
	delete payload;
	delete items;
	return Plugin_Stop;
}

/** A name to read: TF2's list calls a stock weapon TF_WEAPON_SHOTGUN_PRIMARY, and a taunt of our own has only a slug. */
void Worn_ItemName(const Tf2Item item, char[] name, int maxlen)
{
	if (item.titanTaunt[0] != '\0')
	{
		strcopy(name, maxlen, item.titanTaunt);
		name[0] = CharToUpper(name[0]);
		ReplaceString(name, maxlen, "-", " ");
		ReplaceString(name, maxlen, "_", " ");
	}
	else
	{
		Rand_Name(Slots_StockTwin(item.defindex), name, maxlen);
		if (name[0] == '\0')
		{
			Items_Name(item.defindex, name, maxlen);
		}
	}
	if (item.australium)
	{
		Format(name, maxlen, "Australium %s", name);
	}
}
