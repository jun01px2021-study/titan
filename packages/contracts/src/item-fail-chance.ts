// The chance that using a consumable fails (#310). Staff set it per item, in
// whole percent; 0 (the default) never fails. A failed use does nothing and
// still uses up the item. The server decides once per use (`store.consume`).
//
// Only consumables that are nothing but an effect in game can fail. An item
// that pays out, or that holds a value players paid for (chests, keys,
// tickets, boosts, cash packs, spells kept for the session...), never does:
// a function that is not in the list below cannot have a chance at all.

/** The highest chance staff can set, in percent. */
export const FAIL_CHANCE_MAX = 100;

/** The consumables that can fail: one effect in game, no reward. */
export const FAIL_CHANCE_FUNCTIONS = [
	"Item_AbyssBreak",
	"Item_AirDive",
	"Item_Anomaly",
	"Item_Armageddon",
	"Item_BeHorsemann",
	"Item_BeLegend1",
	"Item_BeLegend2",
	"Item_BeLegend3",
	"Item_BeLegend4",
	"Item_BeLegend5",
	"Item_BeLegend6",
	"Item_BeLegend7",
	"Item_BeMerasmus",
	"Item_BeSaxtonHale",
	"Item_BeastSoul",
	"Item_BlackHole",
	"Item_BotSpawner",
	"Item_ChainLightning",
	"Item_ChaosRTD",
	"Item_ChatMegaphone",
	"Item_CrumpkinPatch",
	"Item_Deflator",
	"Item_DrTrager",
	"Item_DudNuke",
	"Item_EmoteEnlarger",
	"Item_EternalMidnight",
	"Item_GiantYourself",
	"Item_GlowingDust",
	"Item_GrandFinale",
	"Item_HorsemannEgg",
	"Item_HotPotato",
	"Item_InflatableHands",
	"Item_InflatableHead",
	"Item_InflatableTorso",
	"Item_JuggernautDisc",
	"Item_KickYourself",
	"Item_Launchpad",
	"Item_LuckyRTD",
	"Item_MagicCircle",
	"Item_MapBallot",
	"Item_MegaHulk",
	"Item_MerasmusEgg",
	"Item_MeteorShower",
	"Item_Mirror",
	"Item_MonoculusEgg",
	"Item_NecroSmashAll",
	"Item_Nuke",
	"Item_PandorasCamp",
	"Item_PartyPopper",
	"Item_PocketRTD",
	"Item_RandomTeleport",
	"Item_Reanimate",
	"Item_RoyalTitan",
	"Item_SSfSS",
	"Item_SameRTD",
	"Item_SaxtonHaleEgg",
	"Item_Saxxy",
	"Item_Shield",
	"Item_SkeletonHordeEgg",
	"Item_Slender_SpecialRound",
	"Item_SpaceWarp",
	"Item_SpellCaller",
	"Item_SpinTheWheel",
	"Item_StruckByLightning",
	"Item_TeamCriticals",
	"Item_ThanosSnap",
	"Item_TheDesigner",
	"Item_TimeController",
	"Item_WeatherMachine",
	"Item_ZombieHordeEgg",
] as const;

const FUNCTIONS = new Set<string>(FAIL_CHANCE_FUNCTIONS);

interface FailableItem {
	function?: string | null;
	type?: string | null;
}

/** Whether staff can give this item a chance to fail. */
export const canFail = (item: FailableItem): boolean =>
	(item.type ?? "").includes("Consumable") &&
	FUNCTIONS.has(item.function ?? "");

/** The chance in percent, 0 to 100, that a use of this item fails. */
export function failChanceOf(
	item: FailableItem & { failChance?: number | null }
): number {
	const chance = Math.trunc(Number(item.failChance ?? 0));
	if (!(chance > 0 && canFail(item))) {
		return 0;
	}
	return Math.min(chance, FAIL_CHANCE_MAX);
}
