// Which kind of charged robot a robot is (titantf/titan#883, #1461): Overclocked,
// Australium or Cursed. titan-mvm charges them; titan-robotweapons lets the better
// ones drop their weapon more often (#1830). The numbers, names and colours are
// titan-mvm's (titan-mvm/charge-pure.sp); tests/robotweapons-kinds.sp compares them.
#if defined _titan_robot_kind_included
 #endinput
#endif
#define _titan_robot_kind_included

#define TITAN_KIND_NONE        0
#define TITAN_KIND_OVERCLOCKED 1
#define TITAN_KIND_AUSTRALIUM  2
#define TITAN_KIND_CURSED      3
#define TITAN_KINDS            4

stock const char TITAN_KIND_NAMES[TITAN_KINDS][] = { "", "Overclocked", "Australium", "Cursed" };
/** Its colour in chat. */
stock const char TITAN_KIND_CHAT[TITAN_KINDS][] = { "\x07FFFFFF", "\x075E98D9", "\x07FFD700", "\x078650AC" };

/** The robot's kind now (TITAN_KIND_*). Still there in a Pre hook of its player_death, gone after that. */
native int TitanMvm_RobotKind(int client);

public SharedPlugin __pl_titan_mvm_robotkind =
{
	name = "titan-mvm-robotkind",
	file = "titan-mvm.smx",
	required = 0,
};

public void __pl_titan_mvm_robotkind_SetNTVOptional()
{
	MarkNativeAsOptional("TitanMvm_RobotKind");
}

/** TitanMvm_RobotKind, and TITAN_KIND_NONE when titan-mvm is not loaded. */
stock int Titan_RobotKind(int client)
{
	if (client < 1 || client > MaxClients || GetFeatureStatus(FeatureType_Native, "TitanMvm_RobotKind") != FeatureStatus_Available)
	{
		return TITAN_KIND_NONE;
	}
	int kind = TitanMvm_RobotKind(client);
	return kind > TITAN_KIND_NONE && kind < TITAN_KINDS ? kind : TITAN_KIND_NONE;
}
