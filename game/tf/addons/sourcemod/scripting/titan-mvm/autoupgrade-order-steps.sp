// titan-mvm auto-upgrade: the steps of a class in a player's own order (titantf/titan#1327, #1640).
// Pure rules, so tests/test-titan-mvm-autoupgrade.sp includes this file on its own, after autoupgrade-steps.sp and
// autoupgrade-order-pure.sp. Used by autoupgrade-order.sp. The website has the same list in upgradesOf
// (packages/contracts/src/mvm-upgrade-order.ts): change both.

// The canteen charges TF2 sells. The last one is for the Engineer only.
static const char s_OrderCharges[][] = { "critboost", "ubercharge", "refill_ammo", "recall", "building instant upgrade" };

/** The steps of a class in the player's order: groups, picks, then the plan. Close it. */
ArrayList AutoOrder_Make(int class, AutoOrder order)
{
	ArrayList steps = AutoOrder_Steps(class);
	ArrayList plan = new ArrayList(sizeof(AutoStep));
	AutoStep step;
	for (int rank = 0; rank < AUTO_ORDER_RANKS; rank++)
	{
		for (int s = 0; s < steps.Length; s++)
		{
			steps.GetArray(s, step);
			int id = AutoOrder_StepId(step);
			step.own = AutoOrder_PickAt(order, id) != -1;
			// What Titan's plan does not name is only bought from here when the player picked it.
			if (AutoOrder_Rank(order, AutoUpgrade_GroupOf(step.slot), id) != rank || (s >= g_hAutoPlans[class].Length && !step.own))
			{
				continue;
			}
			step.extra = step.extra && !step.own;
			step.most = step.own ? 0 : step.most;
			plan.PushArray(step);
		}
	}
	delete steps;
	return plan;
}

/**
 * All that can be picked for a class: the steps of its plan, then the other canteen charges and what is
 * never bought otherwise, and the extended upgrades (step.more, #1640) that none of these name. A step the plan
 * splits in levels is in it twice (AutoOrder_Again). Close it.
 */
ArrayList AutoOrder_Steps(int class)
{
	ArrayList steps = g_hAutoPlans[class].Clone();
	int planned = steps.Length, charges = sizeof(s_OrderCharges);
	if (view_as<TFClassType>(class) != TFClass_Engineer)
	{
		charges--;
	}
	AutoStep step, other;
	step.slot = AUTO_SLOT_CANTEEN;
	for (int i = 0; i < charges; i++)
	{
		bool has = false;
		for (int s = 0; s < planned && !has; s++)
		{
			steps.GetArray(s, other);
			has = other.slot == AUTO_SLOT_CANTEEN && StrEqual(other.attr, s_OrderCharges[i], false);
		}
		if (!has)
		{
			strcopy(step.attr, sizeof(step.attr), s_OrderCharges[i]);
			steps.PushArray(step);
		}
	}
	for (int i = 0; i < g_hAutoNever[class].Length; i++)
	{
		g_hAutoNever[class].GetArray(i, step);
		steps.PushArray(step);
	}
	AutoOrder_AddMore(steps, g_hAutoMore[class]);
	AutoOrder_AddMore(steps, g_hAutoMoreNever[class]);
	return steps;
}

static void AutoOrder_AddMore(ArrayList steps, ArrayList more)
{
	AutoStep step;
	for (int i = 0; i < more.Length; i++)
	{
		more.GetArray(i, step);
		if (!AutoOrder_Names(steps, steps.Length, step))
		{
			steps.PushArray(step);
		}
	}
}

/** True when an earlier step buys the same upgrade: the menu lists it once. */
bool AutoOrder_Again(ArrayList steps, int at)
{
	AutoStep step;
	steps.GetArray(at, step);
	return AutoOrder_Names(steps, at, step);
}

/** True when one of the first `count` steps buys the same upgrade. */
static bool AutoOrder_Names(ArrayList steps, int count, AutoStep step)
{
	AutoStep other;
	for (int s = 0; s < count; s++)
	{
		steps.GetArray(s, other);
		if (other.slot == step.slot && StrEqual(other.attr, step.attr, false))
		{
			return true;
		}
	}
	return false;
}

/** The extended ones have a word in front: without it, two of the Sniper's have the same id. */
int AutoOrder_StepId(AutoStep step)
{
	char slot[24];
	AutoUpgrade_SlotName(step.slot, slot, sizeof(slot));
	if (step.more)
	{
		Format(slot, sizeof(slot), "extended %s", slot);
	}
	return AutoOrder_Id(slot, step.attr);
}
