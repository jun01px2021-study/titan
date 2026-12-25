/**
 * The share card of a trade post (#435): what the player offers and what they
 * want for it. Only an open post has a card. A closed or traded one is no
 * longer on offer, and staff may have closed it for what it says.
 */
import { plainPlayerName, plainText } from "@hype/contracts/colour-codes";
import { qualityColor } from "@hype/contracts/items";
import type { MarketItem } from "@hype/contracts/market";
import type {
	TradePost,
	TradePostDetail,
	TradePostWant,
} from "@hype/contracts/trade-posts";

import { brandCardStill } from "@/components/items/brand-cards/spec";
import { formatCredits } from "@/lib/format";
import { credits, someNames } from "@/lib/seo-schema-workshop";

import type { DetailArt, DetailCardModel, DetailItem } from "./detail-card";
import { cardRead } from "./read";
import { clampText, countOf, formatCount } from "./text";
import { CARD_CACHE } from "./theme";

/** A post's id or its short share code, as the page takes them. */
const POST_REF = /^(?:[a-f0-9]{24}|[a-z0-9]{7})$/i;
/** Things named before "and 2 more": in a sentence and in the title. */
const NAMED = 3;
const NAMED_IN_TITLE = 2;
/** Longest item name a line of the card or its alt text carries. */
const NAME_MAX = 50;
/** Figures at the bottom of a card. */
const FACTS_MAX = 3;

const nameOf = (item: MarketItem): string =>
	clampText(plainText(item.name), NAME_MAX);

/** The items the poster still has and can trade. */
const offeredItems = ({ has }: TradePost): MarketItem[] =>
	has.items.flatMap(({ gone, item, stopped }) =>
		item && !(gone || stopped) ? [item] : []
	);

const wantedItems = ({ wants }: TradePost): MarketItem[] =>
	wants.flatMap(({ item, kind }) => (kind === "item" && item ? [item] : []));

function wantText({ amount, item, kind }: TradePostWant): string[] {
	if (kind === "offers") {
		return ["offers"];
	}
	if (kind === "item") {
		return item ? [nameOf(item)] : [];
	}
	if (!amount) {
		return [];
	}
	return [kind === "credits" ? credits(amount) : countOf(amount, "gem")];
}

const tileOf = (item: MarketItem): DetailItem => ({
	color: qualityColor(item.quality),
	src: brandCardStill(item.image, item.name) ?? item.image,
});

/** The offered items; for a post that offers money only, the wanted ones. */
function artOf(
	{ user }: TradePost,
	offered: MarketItem[],
	wanted: MarketItem[]
): DetailArt {
	if (offered.length > 0) {
		return { caption: "Offered", items: offered.map(tileOf), kind: "items" };
	}
	if (wanted.length > 0) {
		return { caption: "Wanted", items: wanted.map(tileOf), kind: "items" };
	}
	return { kind: "avatar", src: user.avatar || null };
}

/** An open trade post; null for one that is closed or traded. */
export function tradePostCard(post: TradePost): DetailCardModel | null {
	if (post.status !== "open") {
		return null;
	}
	const { has, user, wants } = post;
	const offered = offeredItems(post);
	const wanted = wantedItems(post);
	const offers = [
		...offered.map(nameOf),
		...(has.credits > 0 ? [credits(has.credits)] : []),
		...(has.gems > 0 ? [countOf(has.gems, "gem")] : []),
	];
	const asks = wants.flatMap(wantText);
	const wantLine = asks.length > 0 ? someNames(asks, NAMED, "or") : "offers";
	const name = plainPlayerName(user.name) || "A player";
	const hasLine = offers.length > 0 ? `has ${someNames(offers, NAMED)}, ` : "";
	const figures = [
		{ label: "Items offered", n: offered.length, value: formatCount },
		{ label: "Credits offered", n: has.credits, value: formatCredits },
		{ label: "Gems offered", n: has.gems, value: formatCount },
		{ label: "Items wanted", n: wanted.length, value: formatCount },
	];
	return {
		alt: `Trade post by ${name} on titan.tf: ${hasLine}wants ${wantLine}`,
		art: artOf(post, offered, wanted),
		facts: figures
			.filter(({ n }) => n > 0)
			.slice(0, FACTS_MAX)
			.map(({ label, n, value }) => ({ label, value: value(n) })),
		kind: "Trade post",
		person: { avatar: user.avatar || null, name },
		text: `Wants ${wantLine}.`,
		title: someNames(offers, NAMED_IN_TITLE) || "Looking for a trade",
	};
}

/** `/market/posts/<id or code>`, as anybody sees it. */
export async function loadTradePost(
	ref: string | undefined
): Promise<DetailCardModel | null> {
	if (!(ref && POST_REF.test(ref))) {
		return null;
	}
	const detail = await cardRead<TradePostDetail>(
		`/api/market/posts/${ref}`,
		CARD_CACHE.trade
	);
	return detail ? tradePostCard(detail.post) : null;
}
