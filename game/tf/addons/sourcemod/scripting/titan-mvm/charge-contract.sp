// titan-mvm: the contract progress of a destroyed special robot (#1715), for the "Special Robots"
// campaign and the special robot jobs of the contract pool. charge.sp calls it for every special robot
// that dies with a reward; robots staff brought in (sm_specialrobot) never get here.

/**
 * Contract progress for a destroyed special robot (#1715): one for the player who destroyed it and one
 * for the assister, in MvM and on normal servers. Never for a robot of staff (its callers).
 */
void Charge_Progress(int tier, bool guest, int attacker, int assister)
{
	static const char laws[][] = { LAW_DESTROY_OVERCLOCKED, LAW_DESTROY_AUSTRALIUM, LAW_DESTROY_CURSED };
	int kind = tier - CHARGE_OVER;
	if (kind < 0 || kind >= sizeof(laws) || GetFeatureStatus(FeatureType_Native, "Law_Progress") != FeatureStatus_Available)
	{
		return;
	}
	int counted;
	if (Visitor_IsFoe(guest, attacker))
	{
		Law_Progress(attacker, 0, laws[kind]);
		counted++;
	}
	if (assister != attacker && Visitor_IsFoe(guest, assister))
	{
		Law_Progress(assister, 0, laws[kind]);
		counted++;
	}
	LogMessage("Special robot: %s destroyed, contract progress for %d player(s)", g_sChargeNames[tier], counted);
}
