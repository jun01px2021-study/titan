// titan-legends: the contract progress of a destroyed legend (#1715), for the "Defeat the Legends"
// campaign. fight.sp calls it at each legend's death: a wave or neutral legend and a Legend Egg's
// (which brings a beaten one back, #1975) count, a legend staff spawned does not.

/**
 * The contract of the legend of `slot` (#1715): one for everyone here who hurt it, its killer and the
 * assister. Before Fight_Killed, which frees the slot. Never for a legend staff spawned.
 */
void Fight_Contract(int slot, int attacker, int assister)
{
	static const char laws[][] = {
		LAW_DESTROY_LEGEND_1, LAW_DESTROY_LEGEND_2, LAW_DESTROY_LEGEND_3, LAW_DESTROY_LEGEND_4,
		LAW_DESTROY_LEGEND_5, LAW_DESTROY_LEGEND_6, LAW_DESTROY_LEGEND_7
	};
	int index = g_Boss[slot].slot - 1;
	if (!g_bLaw || index < 0 || index >= sizeof(laws) || !Legends_OriginCountsContract(g_iBossOrigin[slot]))
	{
		return;
	}
	int counted;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Legends_IsHuman(client) && (client == attacker || client == assister || g_iBossDealt[slot][client] > 0))
		{
			Legends_Law(client, laws[index], 1);
			counted++;
		}
	}
	LogMessage("Legends: legend slot %d destroyed, contract progress for %d player(s)", index + 1, counted);
}
