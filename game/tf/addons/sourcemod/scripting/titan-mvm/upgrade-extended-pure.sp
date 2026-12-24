// titan-mvm: the extended upgrade station (titantf/titan#1640), the rules only. Used by upgrade-extended.sp, which
// has the explanation. No game state here, so tests/test-titan-mvm-upgrade-lists.sp includes this file on its own.
// Needs <sourcemod>.

/** True when "scout soldier" or "all" names the class. */
bool UpExtPure_Names(const char[] names, const char[] class)
{
	char all[96], one[24];
	FormatEx(all, sizeof(all), " %s ", names);
	FormatEx(one, sizeof(one), " %s ", class);
	return StrEqual(names, "all", false) || StrContains(all, one, false) != -1;
}

/**
 * True when a line of a mission file gives the station its own upgrades: rafmod's keys, or an output that sets the
 * list. The line has no comment any more.
 */
bool UpExtPure_OwnLine(const char[] line)
{
	static const char keys[][] = { "CustomUpgradesFile", "ExtendedUpgrades", "ExtendedUpgradesOnly" };
	if (StrContains(line, "SetCustomUpgradesFile", false) != -1)
	{
		return true;
	}
	char key[64];
	BreakString(line, key, sizeof(key));
	for (int i = 0; i < sizeof(keys); i++)
	{
		if (StrEqual(key, keys[i], false))
		{
			return true;
		}
	}
	return false;
}

/** True when the path is a list of the map or the mission: not empty, and not TF2's own. */
bool UpExtPure_OwnPath(const char[] path)
{
	return path[0] != '\0' && StrContains(path, "mvm_upgrades.txt", false) == -1;
}

/**
 * True when a player carries what an upgrade needs. `carried` is ",<class name>:<item>,<class name>:<item>,".
 * One of the parts in `needs` has to be in it, and no "!<item>". Without parts it fits everybody.
 */
bool UpExtPure_Carries(const char[] needs, const char[] carried)
{
	char part[48], item[16];
	bool everybody = true, found = false;
	int next = 0, at = 0;
	while (needs[at] != '\0' && next != -1)
	{
		next = BreakString(needs[at], part, sizeof(part));
		at += next == -1 ? 0 : next;
		if (part[0] == '!')
		{
			FormatEx(item, sizeof(item), ":%s,", part[1]);
			if (StrContains(carried, item) != -1)
			{
				return false;
			}
			continue;
		}
		everybody = false;
		found = found || StrContains(carried, part, false) != -1;
	}
	return everybody || found;
}

/**
 * True when an extra weapon upgrade does something on this weapon. They all work on a hit or a kill, but TF2 also
 * sells them for a Medi Gun, a banner or a lunchbox. Only the one against damage works on anything held.
 */
bool UpExtPure_Works(const char[] attr, int slot, const char[] weapon)
{
	static const char harmless[][] = { "medigun", "buff_item", "lunchbox", "weapon_jar", "parachute", "builder", "sapper", "laser_pointer" };
	if (slot < 0 || slot > 2 || weapon[0] == '\0')
	{
		return false;
	}
	if (StrEqual(attr, "dmg from ranged reduced", false))
	{
		return true;
	}
	for (int i = 0; i < sizeof(harmless); i++)
	{
		if (StrContains(weapon, harmless[i], false) != -1)
		{
			return false;
		}
	}
	return true;
}
