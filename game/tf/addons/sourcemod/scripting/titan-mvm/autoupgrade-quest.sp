// titan-mvm auto-upgrade: the side quest without upgrades. Used by autoupgrade.sp.

// Of titan-missions (sidequest-noupgrades.sp), optional.
native bool TitanMissions_NoUpgradesRunning();

/** True while the no upgrades side quest runs: nothing is bought then. */
bool AutoUpgrade_QuestBlocks()
{
	return GetFeatureStatus(FeatureType_Native, "TitanMissions_NoUpgradesRunning") == FeatureStatus_Available
		&& TitanMissions_NoUpgradesRunning();
}
