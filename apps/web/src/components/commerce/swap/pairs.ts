// Which exchanges the Bank's swap card offers, and how it moves from one to
// the next (#1734). The Coloured gems page puts its own pairs on the same card
// (#2026, coloured-gems/gem-math.ts). Pure rules, tested in pairs.test.ts.
import {
	COLOURED_GEM_CURRENCIES,
	COLOURED_GEMS,
	type ColouredGemCurrency,
} from "@hype/contracts/coloured-gem-rules";
import { safeReturnPage } from "@hype/contracts/return-page";

/** What the Exchange page takes and gives: only these are in its address. */
const EXCHANGE_ASSETS = [
	"gems",
	"credits",
	"refined",
	"keys",
	"plus",
	"card",
] as const;
type ExchangeAsset = (typeof EXCHANGE_ASSETS)[number];
export type Asset = ColouredGemCurrency | ExchangeAsset;

/** In the order the pickers list them. */
const ASSETS: readonly Asset[] = [
	...EXCHANGE_ASSETS,
	...COLOURED_GEM_CURRENCIES,
];

/** What the player has a balance of on the site. */
export type WalletAsset = ColouredGemCurrency | "credits" | "gems";
export type Balances = Partial<Record<WalletAsset, number>>;

export const isColouredGem = (asset: Asset): asset is ColouredGemCurrency =>
	COLOURED_GEM_CURRENCIES.includes(asset as ColouredGemCurrency);

export const isWalletAsset = (asset: Asset): asset is WalletAsset =>
	asset === "credits" || asset === "gems" || isColouredGem(asset);

/**
 * `convert` at once, `trade` over Steam, `card` at the checkout, `colour` for
 * gems of one colour into another.
 */
export type PairKind = "card" | "colour" | "convert" | "trade";

export interface Pair {
	get: Asset;
	kind: PairKind;
	pay: Asset;
}

export const ASSET_NAMES: Record<Asset, string> = {
	bluegems: COLOURED_GEMS.blue.name,
	card: "Card",
	credits: "Credits",
	gems: "Gems",
	greengems: COLOURED_GEMS.green.name,
	keys: "TF2 keys",
	plus: "Titan+",
	redgems: COLOURED_GEMS.red.name,
	refined: "Refined Metal",
	yellowgems: COLOURED_GEMS.yellow.name,
};

/** Always there: gems into credits, at once. */
export const DEFAULT_PAIR: Pair = {
	get: "credits",
	kind: "convert",
	pay: "gems",
};

/**
 * Every exchange the Bank has, in the order the pickers use. Gems for TF2
 * items, metal too, are on Withdraw items (#524).
 */
const PAIRS: readonly Pair[] = [
	DEFAULT_PAIR,
	{ get: "gems", kind: "trade", pay: "refined" },
	{ get: "credits", kind: "trade", pay: "refined" },
	{ get: "plus", kind: "trade", pay: "keys" },
	{ get: "gems", kind: "trade", pay: "keys" },
	{ get: "keys", kind: "card", pay: "card" },
	{ get: "refined", kind: "card", pay: "card" },
];

export const pairKey = (pair: Pair): string => `${pair.pay}-${pair.get}`;

export const findPair = (pay: Asset, get: Asset): Pair | null =>
	PAIRS.find((pair) => pair.pay === pay && pair.get === get) ?? null;

/** What the site offers this player right now. */
export interface Offer {
	/** The card checkout is on, and the player may pay by card. */
	cards: boolean;
	/** The bot gives gems for keys. */
	keysForGems: boolean;
	/** Trades are set up: by the bot, or checked by staff. */
	trades: boolean;
}

export function offeredPairs(offer: Offer): Pair[] {
	return PAIRS.filter((pair) => {
		if (pair.kind === "card") {
			return offer.cards;
		}
		if (pair.kind === "trade") {
			return (
				offer.trades &&
				(pair.pay !== "keys" || pair.get !== "gems" || offer.keysForGems)
			);
		}
		return true;
	});
}

const samePair = (a: Pair, b: Pair) => a.pay === b.pay && a.get === b.get;

export const isOffered = (pair: Pair, offered: readonly Pair[]): boolean =>
	offered.some((each) => samePair(each, pair));

/* -------------------------------- the address ------------------------------- */

const isAsset = (value: string | null): value is ExchangeAsset =>
	EXCHANGE_ASSETS.includes(value as ExchangeAsset);

/** What the player is short of for something they want to buy (#2057). */
export interface SwapNeed {
	/** What they still have to receive: credits in cents, or whole gems. */
	amount: number;
	/** The page of the thing they want to buy, where the way back leads. */
	back?: string;
	currency: NeedCurrency;
}
export type NeedCurrency = "credits" | "gems";

/** `credits-1500`, `gems-40`. */
const NEED_RE = /^(credits|gems)-([1-9]\d{0,14})$/;

const needText = ({ amount, currency }: SwapNeed): string =>
	`${currency}-${Math.max(1, Math.ceil(amount))}`;

export function swapHref(
	pair: Pick<Pair, "get" | "pay">,
	need?: SwapNeed | null
): string {
	const href = `/bank/exchange?pay=${pair.pay}&get=${pair.get}`;
	if (!need) {
		return href;
	}
	const back = safeReturnPage(need.back);
	return `${href}&need=${needText(need)}${back ? `&back=${encodeURIComponent(back)}` : ""}`;
}

/** The exchange that gives `need`: gems for credits, metal for gems. */
export const needHref = (need: SwapNeed): string =>
	swapHref(
		{
			get: need.currency,
			pay: need.currency === "credits" ? "gems" : "refined",
		},
		need
	);

/**
 * The need an address names, or null. Anyone can write an address: only a
 * whole amount counts, and the way back is a page of this site or nothing.
 */
export function needFromAddress(
	need: string | null | undefined,
	back: string | null | undefined
): SwapNeed | null {
	const [, currency, amount] = NEED_RE.exec(need ?? "") ?? [];
	return currency && amount
		? {
				amount: Number(amount),
				back: safeReturnPage(back),
				currency: currency as NeedCurrency,
			}
		: null;
}

/** Metal and keys for gems: picked on Withdraw items, not on this card. */
export const isItemsForGems = (
	pay: string | null,
	get: string | null
): boolean => pay === "gems" && (get === "refined" || get === "keys");

const noExchange = (pay: Asset, get: Asset): string =>
	isItemsForGems(pay, get)
		? `${ASSET_NAMES[get]} can't be bought with gems here.`
		: `${ASSET_NAMES[pay]} can't be exchanged for ${ASSET_NAMES[get]}.`;

/**
 * The pair an address asks for. Half an address picks the first pair with that
 * side; two sides that are never exchanged give the reason with the nearest
 * pair; an address without a pair gives nothing.
 */
export function pairFromAddress(
	pay: string | null,
	get: string | null
): { note: string | null; pair: Pair | null } {
	const from = isAsset(pay) ? pay : null;
	const to = isAsset(get) ? get : null;
	const exact = from && to ? findPair(from, to) : null;
	if (exact) {
		return { note: null, pair: exact };
	}
	const near =
		PAIRS.find((pair) => pair.pay === from) ??
		PAIRS.find((pair) => pair.get === to) ??
		null;
	return {
		note: from && to ? noExchange(from, to) : null,
		pair: near,
	};
}

/* --------------------------------- moving --------------------------------- */

export type Side = "get" | "pay";
const other = (side: Side): Side => (side === "pay" ? "get" : "pay");

/** The assets a side's picker lists, in one fixed order. */
export const assetsOf = (side: Side, offered: readonly Pair[]): Asset[] =>
	ASSETS.filter((asset) => offered.some((pair) => pair[side] === asset));

/**
 * The pair after `asset` is picked on `side`. The other side stays when the
 * two are exchanged; if not it changes too, to the first one that fits.
 * Picking what the other side has turns the exchange around, where it turns.
 */
export function pickAsset(
	current: Pair,
	side: Side,
	asset: Asset,
	offered: readonly Pair[]
): Pair {
	const fits = offered.filter((pair) => pair[side] === asset);
	const across = current[other(side)];
	const kept = fits.find((pair) => pair[other(side)] === across);
	const turned =
		asset === across
			? fits.find((pair) => pair[other(side)] === current[side])
			: undefined;
	return kept ?? turned ?? fits[0] ?? current;
}

/** "Pay with TF2 keys": what else changes when `asset` is picked, or null. */
export function pickNote(
	current: Pair,
	side: Side,
	asset: Asset,
	offered: readonly Pair[]
): string | null {
	const next = pickAsset(current, side, asset, offered);
	if (next[other(side)] === current[other(side)]) {
		return null;
	}
	return side === "get"
		? `Pay with ${ASSET_NAMES[next.pay]}`
		: `You get ${ASSET_NAMES[next.get]}`;
}

const ONE_WAY: Partial<Record<Asset, string>> = {
	credits: "Credits can't be turned back into gems or metal.",
	plus: "Titan+ time can't be turned back into keys.",
};

/** The opposite exchange, or the reason there is none. */
export function flipPair(
	current: Pair,
	offered: readonly Pair[]
): { pair: Pair; reason: null } | { pair: null; reason: string } {
	const pair = offered.find(
		(next) => next.pay === current.get && next.get === current.pay
	);
	if (pair) {
		return { pair, reason: null };
	}
	if (current.pay === "card") {
		return { pair: null, reason: "Nothing is paid out to a card." };
	}
	if (current.get === "gems") {
		return { pair: null, reason: noExchange("gems", current.pay) };
	}
	return {
		pair: null,
		reason:
			ONE_WAY[current.get] ?? "This exchange only goes one way right now.",
	};
}
