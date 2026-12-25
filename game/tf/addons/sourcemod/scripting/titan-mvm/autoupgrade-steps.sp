// titan-mvm auto-upgrade: the steps of the class plans, and how a line of a plan is read (titantf/titan#817, #1640).
// Pure rules, so tests/test-titan-mvm-autoupgrade.sp includes this file on its own, after autoupgrade-lists.sp.
// Used by autoupgrade-data.sp.

#define AUTO_ATTR_LEN 64
#define AUTO_SLOT_PLAYER -1
#define AUTO_SLOT_CANTEEN 9
#define AUTO_GROUP_ITEM 0
#define AUTO_GROUP_PLAYER 1
#define AUTO_GROUP_CANTEEN 2

enum struct AutoStep
{
	int slot;
	char attr[AUTO_ATTR_LEN];
	bool extra;   // waits for the steps before it on TF2's own list
	bool own;     // the player picked it in !upgradeorder (autoupgrade-order.sp)
	int most;     // no more levels than this on TF2's own list, 0 for all of them
	bool more;    // an extended upgrade that no plan names (autoupgrade-extended-data.sp, #1640)
}

#include "autoupgrade-never.sp"
#include "autoupgrade-plans.sp"
#include "autoupgrade-extended-data.sp"

ArrayList g_hAutoPlans[10];     // per TFClassType: AutoStep
ArrayList g_hAutoNever[10];     // per TFClassType: AutoStep, only bought when the player picked it
ArrayList g_hAutoMore[10];      // per TFClassType: AutoStep, the extended upgrades after the plan (#1640)
ArrayList g_hAutoMoreNever[10]; // per TFClassType: AutoStep, extended ones only bought when picked

/**
 * The plans are only in the plugin (autoupgrade-plans.sp). A server's configs/titan-mvm-autoupgrade.txt is
 * not read any more: plugin releases do not update config files, so an old one kept winning over a newer
 * plan (#1327).
 */
void AutoUpgrade_LoadPlans()
{
	if (g_hAutoPlans[0] == null)
	{
		for (int i = 0; i < sizeof(g_hAutoPlans); i++)
		{
			g_hAutoPlans[i] = new ArrayList(sizeof(AutoStep));
			g_hAutoNever[i] = new ArrayList(sizeof(AutoStep));
			g_hAutoMore[i] = new ArrayList(sizeof(AutoStep));
			g_hAutoMoreNever[i] = new ArrayList(sizeof(AutoStep));
		}
	}
	int steps = AutoUpgrade_AddSteps(s_AutoDefaultPlans, sizeof(s_AutoDefaultPlans), g_hAutoPlans, false);
	int never = AutoUpgrade_AddSteps(s_AutoNever, sizeof(s_AutoNever), g_hAutoNever, false);
	never += AutoUpgrade_AddSteps(s_AutoNeverStock, sizeof(s_AutoNeverStock), g_hAutoNever, false, false);
	int more = AutoUpgrade_AddSteps(s_AutoMore, sizeof(s_AutoMore), g_hAutoMore, true);
	int skipped = AutoUpgrade_AddSteps(s_AutoMoreNever, sizeof(s_AutoMoreNever), g_hAutoMoreNever, true);
	LogMessage("autoupgrade: has %d plan steps from the built-in plans, %d upgrades are never bought unless a player picks them (#1693); extended upgrades: %d steps, %d never (#1640)",
		steps, never, more, skipped);
}

/** Reads the lines of a table into the lists of the classes. Returns how many it took. */
static int AutoUpgrade_AddSteps(const char[][] lines, int count, ArrayList plans[10], bool more, bool clear = true)
{
	for (int i = 0; clear && i < sizeof(plans); i++)
	{
		plans[i].Clear();
	}
	int added = 0;
	for (int i = 0; i < count; i++)
	{
		added += AutoUpgrade_AddStep(lines[i], plans, more) ? 1 : 0;
	}
	return added;
}

/** "<class|any> [extra] [<n>x] <slot> <attribute>". */
static bool AutoUpgrade_AddStep(const char[] text, ArrayList plans[10], bool more)
{
	char line[160], word[16];
	strcopy(line, sizeof(line), text);
	AutoStep step;
	step.more = more;
	int pos = BreakString(line, word, sizeof(word));
	int class = AutoUpgrade_ClassOf(word);
	bool any = StrEqual(word, "any");
	int next = pos == -1 ? -1 : BreakString(line[pos], word, sizeof(word));
	if (next != -1 && StrEqual(word, "extra", false))
	{
		step.extra = true;
		pos += next;
		next = BreakString(line[pos], word, sizeof(word));
	}
	if (next != -1 && StringToInt(word) > 0)
	{
		step.most = StringToInt(word);
		pos += next;
		next = BreakString(line[pos], word, sizeof(word));
	}
	if ((class == 0 && !any) || next == -1 || !AutoUpgrade_SlotOf(word, step.slot))
	{
		LogError("autoupgrade: plan line skipped (want \"<class> [extra] [<n>x] <slot> <attribute>\"): %s", line);
		return false;
	}
	strcopy(step.attr, sizeof(step.attr), line[pos + next]);
	TrimString(step.attr);
	StripQuotes(step.attr);
	for (int i = 1; i < sizeof(plans); i++)
	{
		if (any || i == class)
		{
			plans[i].PushArray(step);
		}
	}
	return true;
}

static int AutoUpgrade_ClassOf(const char[] name)
{
	for (int i = 1; i < sizeof(g_AutoClassNames); i++)
	{
		if (StrEqual(name, g_AutoClassNames[i], false))
		{
			return i;
		}
	}
	return 0;
}

static const char s_AutoSlotNames[][] = { "primary", "secondary", "melee", "slot3", "sapper", "pda", "watch", "slot7", "slot8", "canteen" };

/** The item slot of TF2's upgrade command (upgrade-menu.sp); player upgrades are -1. */
static bool AutoUpgrade_SlotOf(const char[] name, int &slot)
{
	if (StrEqual(name, "player", false))
	{
		slot = AUTO_SLOT_PLAYER;
		return true;
	}
	for (int i = 0; i < sizeof(s_AutoSlotNames); i++)
	{
		if (StrEqual(name, s_AutoSlotNames[i], false))
		{
			slot = i;
			return true;
		}
	}
	return false;
}

/** The slot's name in the plans and the log. */
void AutoUpgrade_SlotName(int slot, char[] out, int size)
{
	if (slot == AUTO_SLOT_PLAYER)
	{
		strcopy(out, size, "player");
	}
	else if (slot >= 0 && slot < sizeof(s_AutoSlotNames))
	{
		strcopy(out, size, s_AutoSlotNames[slot]);
	}
	else
	{
		strcopy(out, size, "-");
	}
}

/** The part of the station's list a slot's upgrades are in ("ui_group"). */
int AutoUpgrade_GroupOf(int slot)
{
	switch (slot)
	{
		case AUTO_SLOT_PLAYER:
		{
			return AUTO_GROUP_PLAYER;
		}
		case AUTO_SLOT_CANTEEN:
		{
			return AUTO_GROUP_CANTEEN;
		}
	}
	return AUTO_GROUP_ITEM;
}
