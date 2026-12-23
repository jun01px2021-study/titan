// The gold weapon of an Australium robot (titantf/titan#1763). titan-mvm says
// which robot is one, titan-cosmetics makes what it holds gold (skin_robot.sp).
#if defined _titan_gold_weapon_included
 #endinput
#endif
#define _titan_gold_weapon_included

/**
 * The weapon in the robot's hands is gold from now on, the next ones it draws
 * too, until this is called with false. Cheap to call again and again.
 */
native void TitanSkin_GoldRobot(int client, bool on);

/** TitanSkin_GoldRobot; does nothing without titan-cosmetics. */
stock void Titan_GoldRobotWeapon(int client, bool on)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanSkin_GoldRobot") == FeatureStatus_Available)
	{
		TitanSkin_GoldRobot(client, on);
	}
}

public SharedPlugin __pl_titan_gold_weapon =
{
	name = "titan-cosmetics",
	file = "titan-cosmetics.smx",
	required = 0,
};

public void __pl_titan_gold_weapon_SetNTVOptional()
{
	MarkNativeAsOptional("TitanSkin_GoldRobot");
}
