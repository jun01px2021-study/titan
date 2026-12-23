// Players hire each other as targets on the Idle server (titantf/titan#1758):
// titan-hire runs the clock, the website holds the gems. Another plugin that
// pays for farm time or protects players asks here who works for someone now.
#if defined _titan_hire_included
 #endinput
#endif
#define _titan_hire_included

#define TITAN_HIRE_LIBRARY "titan-hire"

/**
 * Does this player stand as a hired target right now, with the clock running?
 * Then the hirer pays for these minutes: no free farm time for them, and no
 * god mode, or nobody could level a weapon on the player.
 */
native bool TitanHire_IsHiredTarget(int client);

/** TitanHire_IsHiredTarget, false without titan-hire. */
stock bool TitanHire_Works(int client)
{
	return GetFeatureStatus(FeatureType_Native, "TitanHire_IsHiredTarget") == FeatureStatus_Available
		&& TitanHire_IsHiredTarget(client);
}

public SharedPlugin __pl_titan_hire =
{
	name = "titan-hire",
	file = "titan-hire.smx",
	required = 0,
};

public void __pl_titan_hire_SetNTVOptional()
{
	MarkNativeAsOptional("TitanHire_IsHiredTarget");
}
