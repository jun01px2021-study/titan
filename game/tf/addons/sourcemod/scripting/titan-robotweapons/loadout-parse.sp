// titan-robotweapons: one weapon of the site's answer (GET /players/:id/weapons,
// loadout.sp) as the weapon the player gets.

/** Weapon slots a class picks for: primary, secondary, melee. */
#define ROBOTLOADOUT_SLOTS 3

/** One weapon of the answer; false for one that can not be given. */
bool Loadout_Parse(int client, JSONObject weapon, RobotWeaponItem item)
{
	char id[32], word[16];
	item.classType = weapon.GetInt("classType");
	item.slot = weapon.GetInt("slot");
	if (item.classType < 1 || item.classType > 9 || item.slot < 0 || item.slot >= ROBOTLOADOUT_SLOTS
		|| !weapon.GetString("entityClass", item.classname, sizeof(RobotWeaponItem::classname))
		|| !RobotWeapon_IsHoldable(item.classname)
		|| !weapon.GetString("title", item.title, sizeof(RobotWeaponItem::title))
		|| !weapon.GetString("inventoryId", id, sizeof(id)) || id[0] == '\0')
	{
		return false;
	}
	weapon.GetString("source", word, sizeof(word));
	item.source = RobotWeapon_SourceOfName(word);
	item.defindex = weapon.GetInt("defindex");
	item.scale = Loadout_Number(weapon, "scale");
	item.attrCount = Loadout_Attrs(weapon, item.attrs, item.values, TITAN_FOUND_ATTRS_MAX);
	item.keptBy = GetSteamAccountID(client);
	item.maxDurability = weapon.GetInt("maxDurability");
	item.copy = Copies_Open(item.keptBy, id, weapon.GetInt("durability"), item.maxDurability);
	item.durability = Copies_Left(client, item);
	if (Loadout_Has(weapon, "tier") && weapon.GetString("tier", word, sizeof(word)))
	{
		item.tier = TitanFound_TierOfName(word);
	}
	RobotWeapon_SetRarity(item);
	if (Loadout_Has(weapon, "rarity") && weapon.GetString("rarity", word, sizeof(word)))
	{
		TitanRarity_OfName(word, item.rarity); // decided when it dropped (#1656)
	}
	if (Loadout_Has(weapon, "robot"))
	{
		JSONObject robot = view_as<JSONObject>(weapon.Get("robot"));
		item.robot.attrCount = Loadout_Attrs(robot, item.robot.attrs, item.robot.values, TITAN_FOUND_LISTED);
		item.robot.health = robot.GetInt("health");
		item.robot.scale = Loadout_Number(robot, "scale");
		robot.GetString("model", item.robot.model, sizeof(TitanWeaponRobot::model));
		delete robot;
		TitanFound_LimitRobot(item.robot);
	}
	return true;
}

/** The answer has this field: a site from before it does not send it. */
static bool Loadout_Has(JSONObject from, const char[] key)
{
	return from.HasKey(key) && !from.IsNull(key);
}

/** The attributes ([{id, value}]) of the weapon, or of the robot that dropped it. Returns how many. */
static int Loadout_Attrs(JSONObject from, int[] ids, float[] values, int maxlen)
{
	int count = 0;
	JSONArray attrs = view_as<JSONArray>(from.Get("attrs"));
	for (int i = 0; i < attrs.Length && count < maxlen; i++)
	{
		JSONObject attr = view_as<JSONObject>(attrs.Get(i));
		ids[count] = attr.GetInt("id");
		values[count++] = Loadout_Number(attr, "value");
		delete attr;
	}
	delete attrs;
	return count;
}

/** A JSON number as a float: ripext reads a whole one only with GetInt. */
static float Loadout_Number(JSONObject from, const char[] key)
{
	int whole = from.GetInt(key);
	return whole != 0 ? float(whole) : from.GetFloat(key);
}
