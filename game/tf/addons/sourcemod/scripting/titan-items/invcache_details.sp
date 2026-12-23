// titan-items: what the inventory cache knows of single items: lookups in the
// cached backpack rows (inspect, preview), optimistic edits of those rows after
// a press (titan-items/actions.sp), and the inspect details read per row. The
// pages and the epoch belong to invcache.sp; a detail read before the last item
// move is stale and only fills a missing entry.

#define INVCACHE_MAX_DETAILS 16

static StringMap s_Details[MAXPLAYERS + 1];   // inventoryId -> JSON detail (owned)
static StringMap s_DetailEpoch[MAXPLAYERS + 1]; // inventoryId -> epoch it was read at

/** Forget every cached detail of the slot (InvCache_Drop). */
void InvCache_DropDetails(int client)
{
	InvCache_FreeMap(s_Details[client]);
	delete s_DetailEpoch[client];
}

/**
 * The first cached row whose `field` ("inventoryId", "itemRef") equals `value`;
 * the CALLER deletes it. An item has a row per Unusual effect (#1724): by
 * "itemRef" the equipped one comes before the first.
 */
JSONObject InvCache_FindRow(int client, const char[] field, const char[] value)
{
	StringMap pages = InvCache_Pages(client);
	if (pages == null)
	{
		return null;
	}
	StringMapSnapshot snap = pages.Snapshot();
	char key[96];
	char text[ITEM_ID_LEN];
	JSONObject found = null;
	bool byRef = StrEqual(field, "itemRef");
	bool done = false;
	for (int i = 0; i < snap.Length && !done; i++)
	{
		snap.GetKey(i, key, sizeof(key));
		JSONObject page;
		pages.GetValue(key, page);
		JSONArray rows = view_as<JSONArray>(page.Get("items"));
		int count = rows == null ? 0 : rows.Length;
		for (int j = 0; j < count && !done; j++)
		{
			JSONObject row = view_as<JSONObject>(rows.Get(j));
			if (row.GetString(field, text, sizeof(text)) && StrEqual(text, value))
			{
				done = !byRef || row.GetBool("equipped");
				if (done || found == null)
				{
					delete found;
					found = row;
					continue;
				}
			}
			delete row;
		}
		delete rows;
	}
	delete snap;
	return found;
}

/**
 * The cached detail of an inventory row, as a new handle the CALLER deletes, or
 * null. `fresh`: read after the last item move (no refresh needed).
 */
JSON InvCache_GetDetail(int client, const char[] inventoryId, bool &fresh)
{
	fresh = false;
	JSON body = null;
	if (s_Details[client] == null || !InvCache_Owns(client)
		|| !s_Details[client].GetValue(inventoryId, body))
	{
		return null;
	}
	int epoch;
	fresh = s_DetailEpoch[client] != null && s_DetailEpoch[client].GetValue(inventoryId, epoch) && epoch == InvCache_Epoch(client);
	return view_as<JSON>(CloneHandle(body));
}

/** Store a detail read at `epoch` (an older read only fills a missing entry). */
void InvCache_PutDetail(int client, const char[] inventoryId, int epoch, JSON body)
{
	InvCache_Claim(client);
	if (s_Details[client] == null)
	{
		s_Details[client] = new StringMap();
		s_DetailEpoch[client] = new StringMap();
	}
	JSON old = null;
	bool had = s_Details[client].GetValue(inventoryId, old);
	if (had && epoch != InvCache_Epoch(client))
	{
		return;
	}
	if (!had && s_Details[client].Size >= INVCACHE_MAX_DETAILS)
	{
		InvCache_FreeMap(s_Details[client]);
		s_Details[client] = new StringMap();
		s_DetailEpoch[client].Clear();
	}
	delete old;
	s_Details[client].SetValue(inventoryId, CloneHandle(body));
	s_DetailEpoch[client].SetValue(inventoryId, epoch);
}

void InvCache_ForgetDetail(int client, const char[] inventoryId)
{
	JSON old = null;
	if (s_Details[client] != null && s_Details[client].GetValue(inventoryId, old))
	{
		delete old;
		s_Details[client].Remove(inventoryId);
		s_DetailEpoch[client].Remove(inventoryId);
	}
}

/** Optimistic edit of the cached rows (and details) of one item; reads in flight no longer overwrite. */
void InvCache_Edit(int client, InvCacheEdit edit, const char[] id, bool flag = false, const char[] slot = "")
{
	if (!Items_IsHuman(client) || !InvCache_Owns(client))
	{
		return;
	}
	InvCache_Bump(client);
	char field[16];
	strcopy(field, sizeof(field), edit == Edit_Equipped ? "itemRef" : "inventoryId");
	char key[96];
	char text[ITEM_ID_LEN];
	StringMap pages = InvCache_Pages(client);
	if (pages != null)
	{
		StringMapSnapshot snap = pages.Snapshot();
		for (int i = 0; i < snap.Length; i++)
		{
			snap.GetKey(i, key, sizeof(key));
			JSONObject page;
			pages.GetValue(key, page);
			JSONArray rows = view_as<JSONArray>(page.Get("items"));
			int count = rows == null ? 0 : rows.Length;
			for (int j = count - 1; j >= 0; j--)
			{
				JSONObject row = view_as<JSONObject>(rows.Get(j));
				if (edit == Edit_UnequipAll)
				{
					row.SetBool("equipped", false);
				}
				else if (row.GetString(field, text, sizeof(text)) && StrEqual(text, id))
				{
					switch (edit)
					{
						case Edit_Favourite:
						{
							row.SetBool("favourite", flag);
						}
						case Edit_Equipped, Edit_Worn:
						{
							row.SetBool("equipped", flag);
						}
						case Edit_Consume:
						{
							int copies = row.GetInt("count");
							if (copies <= 1)
							{
								rows.Remove(j);
							}
							else
							{
								row.SetInt("count", copies - 1);
							}
						}
					}
				}
				delete row;
			}
			delete rows;
		}
		delete snap;
	}
	if (s_Details[client] == null)
	{
		return;
	}
	if (edit == Edit_Consume)
	{
		InvCache_ForgetDetail(client, id);
		return;
	}
	StringMapSnapshot snap = s_Details[client].Snapshot();
	for (int i = 0; i < snap.Length; i++)
	{
		snap.GetKey(i, key, sizeof(key));
		JSONObject detail;
		s_Details[client].GetValue(key, detail);
		if (edit != Edit_UnequipAll && (!detail.GetString(field, text, sizeof(text)) || !StrEqual(text, id)))
		{
			continue;
		}
		if (edit == Edit_Favourite)
		{
			detail.SetBool("favourite", flag);
		}
		else if (flag && slot[0] == '\0')
		{
			InvCache_ForgetDetail(client, key); // the server picks the slot: read it again
		}
		else
		{
			JSONArray slots = new JSONArray();
			if (flag)
			{
				slots.PushString(slot);
			}
			detail.Set("equippedSlots", slots);
			delete slots;
		}
	}
	delete snap;
}
