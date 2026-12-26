// titan-items: the loadout preset in use, by the name its owner gave it, and the
// class a change is made as (#2024). The menu of the presets is in asks.sp.

/** The preset in use, as its owner named it, or its letter. */
void Slots_PresetName(int client, char[] out, int maxlen)
{
	if (g_bApi)
	{
		TitanPreset_Name(client, g_iPreset[client], out, maxlen);
		return;
	}
	TitanPreset_Letter(g_iPreset[client], out, maxlen);
}

/** The class the change is made as: it goes into that class's own pick, when it has one in the slot (#2024). */
void Actions_AddClass(int client, JSONObject payload)
{
	int classType = view_as<int>(TF2_GetPlayerClass(client));
	if (classType >= 1 && classType <= 9)
	{
		payload.SetInt("class", classType);
	}
}
