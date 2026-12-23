// Part of test-titan-robotweapons.sp: where a weapon dropped (#1652), the names
// titan/found-weapon-rules makes of the mission and of the robot.

/** The mission is saved without folder and ".pop", as the site names it (#1652). */
void Test_MissionOf()
{
	char mission[128];
	TitanFound_MissionOf("scripts/population/mvm_coaltown_advanced.pop", mission, sizeof(mission));
	AssertStrEq("a popfile", mission, "mvm_coaltown_advanced");
	TitanFound_MissionOf("mvm_rottenburg.POP", mission, sizeof(mission));
	AssertStrEq("no folder", mission, "mvm_rottenburg");
	TitanFound_MissionOf("Adv Android Annihilation", mission, sizeof(mission));
	AssertStrEq("a name the mission gave itself", mission, "Adv Android Annihilation");
	TitanFound_MissionOf("mvm_area_52_rc3.1", mission, sizeof(mission));
	AssertStrEq("another dot stays", mission, "mvm_area_52_rc3.1");
	TitanFound_MissionOf("", mission, sizeof(mission));
	AssertStrEq("none", mission, "");
}

void Test_CleanName()
{
	char name[96];
	strcopy(name, sizeof(name), "\x01Giant\x05 Soldier ");
	TitanFound_CleanName(name);
	AssertStrEq("no colour codes", name, "Giant  Soldier");
	strcopy(name, sizeof(name), " \x01 ");
	TitanFound_CleanName(name);
	AssertStrEq("nothing left", name, "");
}
