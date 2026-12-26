// titan-server: maps that force a weapon do it on the server (titantf/titan#2585).
//
// A "force melee" zone of a map sends the key slot3 to the player's game with a
// point_clientcommand. With a menu open that key picks line 3 of the menu, and TF2 refuses
// the pick because the server sent it: the menu closes and nothing is chosen. The zones are
// changed before the map's entities exist, so that they switch the weapon and send no key.

void MapSlots_OnMapInit(const char[] map)
{
	ArrayList names = MapSlots_Senders();
	int changed = 0;
	if (names.Length > 0)
	{
		int entries = EntityLump.Length();
		for (int i = 0; i < entries; i++)
		{
			EntityLumpEntry entry = EntityLump.Get(i);
			changed += MapSlots_Change(entry, names);
			delete entry;
		}
	}
	delete names;
	if (changed > 0)
	{
		LogMessage("Map weapon zones: %d on %s switch the weapon without a key press, so menus stay open", changed, map);
	}
}

/** The names of the map's point_clientcommand entities. The caller closes the list. */
static ArrayList MapSlots_Senders()
{
	ArrayList names = new ArrayList(ByteCountToCells(128));
	char value[128];
	int entries = EntityLump.Length();
	for (int i = 0; i < entries; i++)
	{
		EntityLumpEntry entry = EntityLump.Get(i);
		if (entry.GetNextKey("classname", value, sizeof(value)) != -1 && StrEqual(value, "point_clientcommand", false)
			&& entry.GetNextKey("targetname", value, sizeof(value)) != -1 && value[0] != '\0' && names.FindString(value) == -1)
		{
			names.PushString(value);
		}
		delete entry;
	}
	return names;
}

/** Changes the outputs of one entity that send a weapon key; returns how many. */
static int MapSlots_Change(EntityLumpEntry entry, ArrayList names)
{
	char key[64], value[MAPSLOTS_VALUE], name[128], updated[MAPSLOTS_VALUE];
	int changed = 0;
	int keys = entry.Length;
	for (int k = 0; k < keys; k++)
	{
		entry.Get(k, key, sizeof(key), value, sizeof(value));
		for (int n = 0; n < names.Length; n++)
		{
			names.GetString(n, name, sizeof(name));
			if (MapSlots_Rewrite(value, name, updated, sizeof(updated)))
			{
				entry.Update(k, NULL_STRING, updated);
				changed++;
				break;
			}
		}
	}
	return changed;
}
