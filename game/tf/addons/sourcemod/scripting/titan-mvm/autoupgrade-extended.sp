// titan-mvm auto-upgrade: the extended upgrades (titantf/titan#1640). Used by autoupgrade-spend.sp.
//
// Where the map has the extended upgrade station (upgrade-extended.sp), the cash goes on after the plan of TF2's own
// upgrades: first the extended ones that suit the class, best first (autoupgrade-extended-data.sp), then every other
// upgrade the player's items take (autoupgrade-rest.sp). What does nothing for what the player carries is left out,
// as in !upgrades (UpExt_Fits). The plan's own steps see TF2's list only, so an upgrade that a plan names for the
// Machine Attacks lists waits for its place here. A player's own pick is bought first, extended or not.
//
// Log lines (grep "autoupgrade:"): the buys and skips of autoupgrade-spend.sp, with reason=extended level<l> and the
// list Scout-list (on the station's panel of the class) or EXTENDED-list (in !upgrades only).

static char s_sMoreCarried[1024];   // what the player whose cash is spent now carries

/** Before a batch. */
void AutoMore_Begin(int client)
{
	if (UpExt_On())
	{
		UpExt_Carried(client, s_sMoreCarried, sizeof(s_sMoreCarried));
	}
}

/** False when the upgrade at this place of the list is an extended one that does nothing for the player. */
bool AutoMore_Fits(int client, int place, int slot)
{
	return !UpExt_Is(place) || UpExt_Fits(client, place, slot, s_sMoreCarried);
}

/** Buys the extended upgrades of the class, inside the batch of AutoUpgrade_Spend. False when cash is saved for one. */
bool AutoMore_Spend(int client, int class, ArrayList plan, const char[] kind, int &count, bool &begun, bool &limited)
{
	int waiting = -1;
	char reason[32];
	AutoStep step, held;
	for (int place = 0; place < AUTO_ORDER_GROUPS; place++)
	{
		for (int s = 0; s < g_hAutoMore[class].Length && !limited; s++)
		{
			g_hAutoMore[class].GetArray(s, step);
			if (AutoOrder_Place(client, AutoUpgrade_GroupOf(step.slot)) != place || !AutoUpgrade_ListHas(step) || AutoRest_InPlan(plan, step, true))
			{
				continue;
			}
			if (waiting != -1 && (step.extra || AutoOrder_Holds(client, held, step)))
			{
				FormatEx(reason, sizeof(reason), "saving-for-extended%d", waiting + 1);
				AutoUpgrade_Decide(client, class, AUTO_STEP_SAVING, false, step.slot, step.attr, 0, AutoUpgrade_Cash(client), reason);
				return false;
			}
			if (!AutoUpgrade_CanTake(client, step, reason, sizeof(reason)) || !AutoRest_Fits(client, step, reason, sizeof(reason)))
			{
				continue; // most of these are for other weapons: not worth a line each
			}
			int price = 0;
			int levels = AutoUpgrade_BuyStep(client, class, AUTO_STEP_MORE + s, step, kind, count, begun, limited, price, reason, sizeof(reason));
			if (StrEqual(reason, "cash") && waiting == -1)
			{
				waiting = s;
				held = step;
			}
			if (!StrEqual(reason, "not-for-item"))
			{
				AutoUpgrade_Decide(client, class, AUTO_STEP_MORE + s, false, step.slot, step.attr, price, AutoUpgrade_Cash(client), reason);
			}
			if (levels > 0)
			{
				AutoHint_Bought(client, step.slot, step.attr, levels);
				AutoRest_Bought(client, step.slot);
			}
		}
	}
	return waiting == -1;
}
