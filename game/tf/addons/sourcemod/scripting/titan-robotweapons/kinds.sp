// titan-robotweapons: the kind of the robot that drops a weapon (#1830). An
// Overclocked, Australium or Cursed robot (titan-mvm, titan/robot-kind) has its own
// drop chances and tier shares, one convar each; a normal robot keeps
// titan_robotweapons_chance, _giant_chance and _tier_*. The robot's faster firing
// is on its weapon already (titan-mvm sets it there), so the weapon brings it along
// with its other stats: nothing is added here. The rules are in kind-rules.sp.

static ConVar s_cvKindChance[TITAN_KINDS];
static ConVar s_cvKindGiant[TITAN_KINDS];
static ConVar s_cvKindBase[TITAN_KINDS];
static ConVar s_cvKindMythic[TITAN_KINDS];
static ConVar s_cvKindExotic[TITAN_KINDS];

void Kinds_Start()
{
	s_cvKindChance[TITAN_KIND_OVERCLOCKED] = CreateConVar("titan_robotweapons_overclocked_chance", ROBOTKIND_OVERCLOCKED_CHANCE,
		"Chance (0-1) that an Overclocked robot drops its weapon when killed (#1830)", _, true, 0.0, true, 1.0);
	s_cvKindGiant[TITAN_KIND_OVERCLOCKED] = CreateConVar("titan_robotweapons_overclocked_giant_chance", ROBOTKIND_OVERCLOCKED_GIANT,
		"Chance (0-1) that an Overclocked giant drops its weapon when killed", _, true, 0.0, true, 1.0);
	s_cvKindBase[TITAN_KIND_OVERCLOCKED] = CreateConVar("titan_robotweapons_overclocked_tier_base", ROBOTKIND_OVERCLOCKED_BASE,
		"Share of an Overclocked robot's weapons that are Base, next to the other two tiers", _, true, 0.0, true, 1000.0);
	s_cvKindMythic[TITAN_KIND_OVERCLOCKED] = CreateConVar("titan_robotweapons_overclocked_tier_mythic", ROBOTKIND_OVERCLOCKED_MYTHIC,
		"Share of an Overclocked robot's weapons that are Mythic", _, true, 0.0, true, 1000.0);
	s_cvKindExotic[TITAN_KIND_OVERCLOCKED] = CreateConVar("titan_robotweapons_overclocked_tier_exotic", ROBOTKIND_OVERCLOCKED_EXOTIC,
		"Share of an Overclocked robot's weapons that are Exotic", _, true, 0.0, true, 1000.0);
	s_cvKindChance[TITAN_KIND_AUSTRALIUM] = CreateConVar("titan_robotweapons_australium_chance", ROBOTKIND_AUSTRALIUM_CHANCE,
		"Chance (0-1) that an Australium robot drops its weapon when killed (#1830)", _, true, 0.0, true, 1.0);
	s_cvKindGiant[TITAN_KIND_AUSTRALIUM] = CreateConVar("titan_robotweapons_australium_giant_chance", ROBOTKIND_AUSTRALIUM_GIANT,
		"Chance (0-1) that an Australium giant drops its weapon when killed", _, true, 0.0, true, 1.0);
	s_cvKindBase[TITAN_KIND_AUSTRALIUM] = CreateConVar("titan_robotweapons_australium_tier_base", ROBOTKIND_AUSTRALIUM_BASE,
		"Share of an Australium robot's weapons that are Base, next to the other two tiers", _, true, 0.0, true, 1000.0);
	s_cvKindMythic[TITAN_KIND_AUSTRALIUM] = CreateConVar("titan_robotweapons_australium_tier_mythic", ROBOTKIND_AUSTRALIUM_MYTHIC,
		"Share of an Australium robot's weapons that are Mythic", _, true, 0.0, true, 1000.0);
	s_cvKindExotic[TITAN_KIND_AUSTRALIUM] = CreateConVar("titan_robotweapons_australium_tier_exotic", ROBOTKIND_AUSTRALIUM_EXOTIC,
		"Share of an Australium robot's weapons that are Exotic", _, true, 0.0, true, 1000.0);
	s_cvKindChance[TITAN_KIND_CURSED] = CreateConVar("titan_robotweapons_cursed_chance", ROBOTKIND_CURSED_CHANCE,
		"Chance (0-1) that a Cursed robot drops its weapon when killed (#1830)", _, true, 0.0, true, 1.0);
	s_cvKindGiant[TITAN_KIND_CURSED] = CreateConVar("titan_robotweapons_cursed_giant_chance", ROBOTKIND_CURSED_GIANT,
		"Chance (0-1) that a Cursed giant drops its weapon when killed", _, true, 0.0, true, 1.0);
	s_cvKindBase[TITAN_KIND_CURSED] = CreateConVar("titan_robotweapons_cursed_tier_base", ROBOTKIND_CURSED_BASE,
		"Share of a Cursed robot's weapons that are Base, next to the other two tiers", _, true, 0.0, true, 1000.0);
	s_cvKindMythic[TITAN_KIND_CURSED] = CreateConVar("titan_robotweapons_cursed_tier_mythic", ROBOTKIND_CURSED_MYTHIC,
		"Share of a Cursed robot's weapons that are Mythic", _, true, 0.0, true, 1000.0);
	s_cvKindExotic[TITAN_KIND_CURSED] = CreateConVar("titan_robotweapons_cursed_tier_exotic", ROBOTKIND_CURSED_EXOTIC,
		"Share of a Cursed robot's weapons that are Exotic", _, true, 0.0, true, 1000.0);
}

/** The robot is a giant. A charged one is drawn bigger, so of those only the game's own giants count. */
bool Kinds_IsGiant(int robot, int kind)
{
	return kind == TITAN_KIND_NONE ? Titan_IsGiant(robot) : GetEntProp(robot, Prop_Send, "m_bIsMiniBoss") != 0;
}

/** The chance that a robot of this source and kind drops its weapon. */
float Kinds_Chance(RobotWeaponSource source, int kind)
{
	if (kind == TITAN_KIND_NONE)
	{
		return RobotWeapon_Chance(source, g_cvChance.FloatValue, g_cvGiantChance.FloatValue);
	}
	return RobotWeapon_Chance(source, s_cvKindChance[kind].FloatValue, s_cvKindGiant[kind].FloatValue);
}

/** Roll the tier of the weapon a robot of this kind drops. */
TitanWeaponTier Kinds_RollTier(int kind)
{
	if (kind == TITAN_KIND_NONE)
	{
		return TitanFound_RollTier();
	}
	return TitanFound_TierOf(GetURandomFloat(), s_cvKindBase[kind].FloatValue, s_cvKindMythic[kind].FloatValue, s_cvKindExotic[kind].FloatValue);
}

/** One log line for a robot's drop: what it is called, the robot, how good it is and how it looks. */
void Kinds_LogDrop(const RobotWeaponItem item, int kind, bool named)
{
	char label[ROBOTWEAPON_LABEL_BYTES], tier[8], rarity[16];
	RobotWeapon_Label(item.title, item.durability, item.maxDurability, label, sizeof(label));
	TitanFound_TierName(item.tier, tier, sizeof(tier));
	TitanRarity_Name(item.rarity, rarity, sizeof(rarity));
	float shots = 1.0;
	for (int i = 0; i < item.attrCount; i++)
	{
		if (item.attrs[i] == 6)
		{
			shots = item.values[i];
		}
	}
	LogMessage("robot weapon dropped: %s, from a %s %s, tier %s, rarity %s, gold %s, time between shots x%.2f, name over it %s, robot health %d, size %.2f, %d attribute(s)",
		label, kind == TITAN_KIND_NONE ? "normal" : TITAN_KIND_NAMES[kind], item.source == RobotWeaponSource_Giant ? "giant" : "robot", tier, rarity,
		TitanFound_IsGold(item.attrs, item.values, item.attrCount) ? "yes" : "no", shots, named ? "yes" : "NO (no entity room)",
		item.robot.health, item.robot.scale, item.robot.attrCount);
}
