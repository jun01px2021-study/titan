// What staff brings in to test it (#1639): robots of sm_specialrobot and forced Team Contracts.
// They pay nothing. titan-mvm knows its forced robots; every plugin that pays for a robot, or
// counts it, asks Titan_IsForcedRobot first. Without titan-mvm no robot is a forced one.
#if defined _titan_stafftest_included
 #endinput
#endif
#define _titan_stafftest_included

/** A robot staff brought in or gave a tier. Still true in its player_death, until it spawns again. */
native bool TitanMvm_IsForcedRobot(int client);

/** Staff tests something: the MvM run is invalid (#1831). `what` is for the server log. Nothing without a run. */
native void TitanMvm_MarkTestRun(const char[] what);

/** sm_specialrobot can bring robots in on this map now. */
native bool TitanMvm_SpecialRobotsHere();

public SharedPlugin __pl_titan_mvm_stafftest =
{
	name = "titan-mvm-stafftest",
	file = "titan-mvm.smx",
	required = 0,
};

public void __pl_titan_mvm_stafftest_SetNTVOptional()
{
	MarkNativeAsOptional("TitanMvm_IsForcedRobot");
	MarkNativeAsOptional("TitanMvm_MarkTestRun");
	MarkNativeAsOptional("TitanMvm_SpecialRobotsHere");
}

/** TitanMvm_IsForcedRobot, and false when titan-mvm is not loaded. */
stock bool Titan_IsForcedRobot(int client)
{
	return client > 0 && client <= MaxClients
		&& GetFeatureStatus(FeatureType_Native, "TitanMvm_IsForcedRobot") == FeatureStatus_Available
		&& TitanMvm_IsForcedRobot(client);
}

/** TitanMvm_MarkTestRun, when titan-mvm is loaded. */
stock void Titan_MarkTestRun(const char[] what)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanMvm_MarkTestRun") == FeatureStatus_Available)
	{
		TitanMvm_MarkTestRun(what);
	}
}
