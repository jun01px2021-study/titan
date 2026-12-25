// titan-cosmetics: the 8 taunt slots of each class (titantf/titan#2014), set on
// titan.tf/loadout with taunts of TF2 and our own (custom_taunts.sp). `!taunt`
// opens them as a panel like !c: keys 1 to 8 play, 9 is the list of all taunts
// (taunt.sp), 0 is Exit. `!taunt 3` and TF2's own taunt menu (command `taunt 3`)
// play a slot too; TF2 keeps its own taunt where the slot is empty.
// titan-tf2loadout reads the slots from the site.

#include "taunt_slots_pure.sp"

/** Seconds the panel stays open. */
#define TAUNT_SLOTS_TIME 15
#define TAUNT_SLOTS_MORE 9

enum struct TauntInSlot
{
	int defindex;
	/** Row of a taunt of our own, -1 for one of TF2. */
	int custom;
	/** Unusual effect of a TF2 taunt. One of our own has that of the player's copy. */
	char effect[128];
}

/** The log has a line for this player on this map: 0 for a taunt of TF2, 1 for one of our own. */
static bool s_bSlotLogged[MAXPLAYERS + 1][2];

void TauntSlots_Forget(int client)
{
	s_bSlotLogged[client][0] = false;
	s_bSlotLogged[client][1] = false;
}

/** What the slot has for the class being played. A taunt of our own that was sold or traded away leaves it at once. */
static bool TauntSlots_Get(int client, int slot, TauntInSlot taunt)
{
	int defindex;
	char slug[CT_SLUG_LEN];
	if (!TitanTf2Loadout_FindTaunt(client, slot, defindex, taunt.effect, sizeof(TauntInSlot::effect), slug, sizeof(slug)))
	{
		return false;
	}
	taunt.defindex = defindex;
	taunt.custom = slug[0] == '\0' ? -1 : CustomTaunts_BySlug(slug);
	return taunt.custom == -1 || !TauntOwned_Known(client) || TauntOwned_Has(client, taunt.custom);
}

static void TauntSlots_Label(const TauntInSlot taunt, char[] label, int maxlen)
{
	if (taunt.custom != -1)
	{
		FormatEx(label, maxlen, "%s (titan.tf)", g_sCtName[taunt.custom]);
		return;
	}
	for (int i = 0; i < sizeof(g_iTauntIds); i++)
	{
		if (g_iTauntIds[i] == taunt.defindex)
		{
			char name[64];
			TauntSlots_Name(name, sizeof(name), g_sTauntNames[i]);
			TitanMenu_Fit(label, maxlen, name);
			return;
		}
	}
	// Newer than taunt_data.sp.
	FormatEx(label, maxlen, "TF2 taunt %d", taunt.defindex);
}

/** Plays the taunt of a slot. False: the slot is empty, or the game refused it. A taunt of our own answers by itself. */
static bool TauntSlots_Play(int client, int slot)
{
	TauntInSlot taunt;
	if (!TauntSlots_Get(client, slot, taunt))
	{
		return false;
	}
	if (taunt.custom != -1)
	{
		if (CustomTaunts_Try(client, taunt.custom))
		{
			TauntSlots_Log(client, slot, taunt);
		}
		return true;
	}
	if (!Taunt_Execute(client, taunt.defindex))
	{
		return false;
	}
	TauntLoadout_Effect(client, taunt.effect);
	TauntSlots_Log(client, slot, taunt);
	return true;
}

/** The first taunt of each kind that a player starts from a slot on this map. */
static void TauntSlots_Log(int client, int slot, const TauntInSlot taunt)
{
	int kind = taunt.custom == -1 ? 0 : 1;
	if (s_bSlotLogged[client][kind])
	{
		return;
	}
	s_bSlotLogged[client][kind] = true;
	char label[49];
	TauntSlots_Label(taunt, label, sizeof(label));
	LogMessage("taunt slots: \"%L\" played slot %d: %s (%s)", client, slot, label, kind == 0 ? "TF2" : "Titan");
}

/** `!taunt 3` and the panel: says why nothing plays. */
void TauntSlots_Use(int client, int slot)
{
	TauntInSlot taunt;
	if (!TauntSlots_Get(client, slot, taunt))
	{
		Cosmetics_Reply(client, "Taunt slot %d is empty. Set it at titan.tf/loadout.", slot);
	}
	else if (!IsPlayerAlive(client))
	{
		Cosmetics_Reply(client, "You must be alive to taunt.");
	}
	else if (!TauntSlots_Play(client, slot))
	{
		Cosmetics_Reply(client, "That taunt can't start right now.");
	}
}

/** TF2's own taunt menu sends `taunt 1` to `taunt 8`: a filled slot plays, else TF2 does its own. */
Action TauntSlots_Command(int client, const char[] command, int slot)
{
	return StrEqual(command, "taunt") && slot >= 1 && slot <= TAUNT_SLOTS && TauntSlots_Play(client, slot)
		? Plugin_Handled : Plugin_Continue;
}

/** The panel of !taunt. */
void TauntSlots_Show(int client)
{
	Panel panel = TitanMenu_Page("Taunts");
	TauntInSlot taunt;
	char row[49]; // eight rows of 48 bytes fit in the 511 bytes of a panel
	bool alive = IsPlayerAlive(client);
	int filled = 0;
	for (int slot = 1; slot <= TAUNT_SLOTS; slot++)
	{
		if (!TauntSlots_Get(client, slot, taunt))
		{
			panel.DrawItem("Empty", ITEMDRAW_DISABLED);
			continue;
		}
		filled++;
		TauntSlots_Label(taunt, row, sizeof(row));
		panel.DrawItem(row, alive ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	}
	if (filled == 0)
	{
		panel.DrawText("Set them at titan.tf/loadout");
	}
	panel.CurrentKey = TAUNT_SLOTS_MORE;
	panel.DrawItem("More");
	TitanMenu_PageEnd(panel, false, false);
	panel.Send(client, TauntSlots_Handler, TAUNT_SLOTS_TIME);
	delete panel;
}

public int TauntSlots_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	if (param >= 1 && param <= TAUNT_SLOTS)
	{
		TauntSlots_Use(client, param);
	}
	else if (param == TAUNT_SLOTS_MORE)
	{
		Taunt_Menu(client, 0);
	}
	return 0;
}
