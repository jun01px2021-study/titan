// titan-consumables: the consumable functions this plugin knows (used by slots.sp and results.sp).

/** Every consumable function this plugin can deliver (contract CONSUMABLE_FUNCTIONS). */
bool Results_IsKnownFunction(const char[] fn)
{
	if (TitanSpell_Index(fn) != -1 || PlayerBoss_Index(fn) != -1 || Extra_Is(fn))
	{
		return true; // #1681, <titan/spells>; #1229, playerboss.sp; #935, extras.sp
	}
	static const char known[][] = {
		"Item_AbyssBreak", "Item_Anomaly", "Item_BasketOfEggs", "Item_BeastSoul", CLASSSWAP_FUNCTION, RTDALL_CHAOS,
		"Item_ChatMegaphone", "Item_ContractBooster", "Item_Deflator", "Item_DrTrager", "Item_DudNuke",
		LIGHTNING_FUNCTION, TEAMCRITS_FUNCTION, LUCKYRTD_FUNCTION, CASHMAGNET_FUNCTION, CRUMPKIN_FUNCTION,
		SPINWHEEL_FUNCTION, ROYALDELIVERY_FUNCTION, LOOTRADAR_FUNCTION, EMOTEENLARGER_FUNCTION, SHOWDOWN_FUNCTION, ROYALEEMOTE_FUNCTION, ROYALEEMOTE_MYTHIC_FUNCTION,
		"Item_EncoreTicket", "Item_EntryTicket", "Item_EscapeTicket", "Item_EternalMidnight", GIANT_FUNCTION, ROYALTITAN_FUNCTION, MEGAHULK_FUNCTION, "Item_GlowingDust",
		"Item_GoldenKey", FINALE_FUNCTION, FIREWORKS_FUNCTION, "Item_HorsemannEgg", "Item_HotPotato", SIMON_FUNCTION, "Item_InflatableHands", "Item_InflatableHead",
		"Item_InflatableTorso", "Item_JuggernautDisc", "Item_KickYourself", "Item_LegendEgg1", "Item_LegendEgg2",
		"Item_LegendEgg3", "Item_LegendEgg4", "Item_LegendEgg5", "Item_LegendEgg6", "Item_LegendEgg7",
		"Item_MagicCircle", "Item_MapBallot", "Item_MedalShower", "Item_MerasmusEgg", "Item_MonoculusEgg", CASHPACK_FUNCTION, CASHPACK_LARGE_FUNCTION,
		CASHPACK_HUGE_FUNCTION, CASHPACK_JACKPOT_FUNCTION, TOURTICKET_FUNCTION, RTDALL_NECRO, "Item_Nuke", ARMAGEDDON_FUNCTION, "Item_PandorasCamp", "Item_PartyPack",
		"Item_PartyPopper", SHIELD_FUNCTION, LAUNCHPAD_FUNCTION, SENTRYCALL_FUNCTION, RISE_FUNCTION, SPELLCALLER_FUNCTION, CHAINLIGHTNING_FUNCTION, METEORSHOWER_FUNCTION, MIRROR_FUNCTION, BLACKHOLE_FUNCTION, TIMECONTROLLER_FUNCTION, AIRDIVE_FUNCTION, "Item_Pinata", "Item_PocketRTD", "Item_QuestAlter", "Item_QueueCutter", WARP_FUNCTION, "Item_Reanimate",
		RTDALL_SAME, "Item_Saxxy", "Item_SkeletonHordeEgg", "Item_Slender_SpecialRound", "Item_SpaceWarp", "Item_SSfSS",
		"Item_StackOfChests", "Item_TheDesigner", "Item_ThanosSnap", "Item_WeatherMachine", GIFTAPULT_FUNCTION, SAXTON_FUNCTION, BOTSPAWNER_FUNCTION,
		ZOMBIEEGG_FUNCTION, GRAVE_FUNCTION, "Item_TriviaBlitz", "Item_CongaLine", BALLOON_FUNCTION
	};
	for (int i = 0; i < sizeof(known); i++)
	{
		if (StrEqual(fn, known[i]))
		{
			return true;
		}
	}
	return false;
}
