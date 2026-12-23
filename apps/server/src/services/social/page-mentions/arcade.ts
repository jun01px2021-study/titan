// Coinflips, the jackpot and Return of the Legends in a text (#1757). The
// first two are 18+ (./index.ts closes them before this is asked). The jackpot
// and the hunt have one page each: their cards show the round on now.
import type { CoinflipSummary, JackpotCurrent } from "@hype/contracts/coinflip";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { PageItem } from "@hype/contracts/page-mentions";

import { getCoinflip, getLobby } from "../../coinflip/coinflip-queries";
import { getCurrentRound } from "../../coinflip/jackpot-queries";
import { type NamedRow, nameSearch } from "../../core/search-names";
import { publicHunt } from "../../legends/read";
import { plainCredits } from "../../market/trade-post-text";
import {
	cardOf,
	count,
	type PageBody,
	type PageSource,
	type PageViewer,
	toFind,
} from "./source";

/** The name in the key of a page without an id. */
const NOW = "now";

const nowOnly = (body: PageBody | null): Map<string, PageBody> =>
	new Map(body ? [[NOW, body]] : []);

/** Finds a page there is one of by its own names, while `there` says it is. */
function findOne(
	row: Omit<NamedRow, "id">,
	there: () => Promise<boolean>
): PageSource["search"] {
	const find = nameSearch({
		cost: 0,
		key: `page:${row.href}`,
		load: async () => ((await there()) ? [{ ...row, id: NOW }] : []),
		ttlMs: 60_000,
	});
	return async (q, _viewer, limit) => (await find(q, limit)).map(toFind);
}

/* -------------------------------- coinflips ------------------------------- */

/** The dearest item its host put in. */
function topItem({ hostItems: [top] }: CoinflipSummary): PageItem | null {
	return top
		? {
				fn: top.effect ?? "",
				id: top.itemId ?? "",
				image: top.image,
				name: top.name,
				quality: top.quality,
				type: top.type ?? "",
			}
		: null;
}

const worth = (cents: number) => ({
	cents,
	label: "Worth",
	value: plainCredits(cents),
});

function coinflipBody(flip: CoinflipSummary, viewer: PageViewer): PageBody {
	const host = plainPlayerName(flip.host?.name);
	const winner = plainPlayerName(flip.winner?.name);
	const by = host ? [{ label: "By", value: host }] : [];
	const shared = { item: topItem(flip), title: `Coinflip #${flip.number}` };
	if (flip.ended) {
		return cardOf({
			...shared,
			facts: [
				{ label: "Status", value: "Ended" },
				...by,
				worth(flip.total),
				...(winner ? [{ label: "Winner", value: winner }] : []),
			],
		});
	}
	const { max, min } = flip.joinRange;
	const own = viewer.userId !== null && flip.host?.userId === viewer.userId;
	return cardOf({
		...shared,
		action: own ? "View" : "Join",
		facts: [
			...by,
			worth(flip.hostSum),
			{
				label: "Join with",
				value: `${plainCredits(min)} to ${plainCredits(max)}`,
			},
		],
	});
}

const findCoinflips = nameSearch({
	cost: 0,
	key: "coinflips",
	load: async () => {
		const { open, recent } = await getLobby();
		return [...open, ...recent].map((flip) => {
			const host = plainPlayerName(flip.host?.name);
			const item = topItem(flip);
			const sum = flip.ended
				? `Ended · ${plainCredits(flip.total)}`
				: plainCredits(flip.hostSum);
			return {
				description: [host, sum].filter(Boolean).join(" · "),
				href: `/arcade/coinflips/${flip.number}`,
				id: String(flip.number),
				...(item
					? {
							image: item.image,
							item: { quality: item.quality, type: item.type },
						}
					: {}),
				keywords: [host, item?.name ?? ""].filter(Boolean),
				name: `Coinflip #${flip.number}`,
			};
		});
	},
	ttlMs: 15_000,
});

export const coinflipPages: PageSource = {
	cards: async (refs, viewer) => {
		const flips = await Promise.all(
			refs.map((ref) => getCoinflip(Number(ref)))
		);
		return new Map(
			flips.flatMap((flip, i): [string, PageBody][] => {
				const ref = refs[i];
				return flip && ref ? [[ref, coinflipBody(flip, viewer)]] : [];
			})
		);
	},
	search: async (q, _viewer, limit) =>
		(await findCoinflips(q, limit)).map(toFind),
};

/* --------------------------------- jackpot -------------------------------- */

const JACKPOT = "Super Jackpot";

function jackpotBody({ round, viewer }: JackpotCurrent): PageBody {
	const players = new Set(
		round.participants.map(({ player }) => player?.userId)
	);
	const entered = viewer?.entered ?? false;
	return cardOf({
		action: entered ? "View" : "Enter",
		facts: [
			...(entered ? [{ label: "Status", value: "You are in" }] : []),
			{ cents: round.sum, label: "Pot", value: plainCredits(round.sum) },
			{ label: "Players", value: count(players.size) },
			{
				label: "Items",
				value: `${count(round.itemCount)} of ${count(round.maxItems)}`,
			},
		],
		time: round.drawAt ? { at: round.drawAt, label: "Ends" } : null,
		title: JACKPOT,
	});
}

export const jackpotPages: PageSource = {
	cards: async (_refs, { userId }) =>
		nowOnly(jackpotBody(await getCurrentRound(userId))),
	search: findOne(
		{
			description: "The round on now",
			href: "/arcade/jackpot",
			keywords: ["Jackpot"],
			name: JACKPOT,
		},
		() => Promise.resolve(true)
	),
};

/* ------------------------- Return of the Legends -------------------------- */

const LEGENDS = "Return of the Legends";

async function legendsBody(): Promise<PageBody | null> {
	const hunt = await publicHunt();
	if (!hunt) {
		return null;
	}
	const { endsAt, legends } = hunt;
	const awake = legends.filter((legend) => legend.status === "awake");
	const beaten = legends.filter((legend) => legend.status === "beaten").length;
	const open = Date.parse(endsAt) > Date.now();
	return cardOf({
		facts: [
			...(open ? [] : [{ label: "Status", value: "Ended" }]),
			{ label: "Fallen", value: `${beaten} of ${legends.length}` },
			...(awake.length > 0
				? [
						{
							label: "Awake",
							value: awake.map((legend) => legend.name).join(", "),
						},
					]
				: []),
		],
		image: awake.find((legend) => legend.art)?.art ?? null,
		time: open ? { at: endsAt, label: "Ends" } : null,
		title: LEGENDS,
	});
}

export const legendsPages: PageSource = {
	cards: async () => nowOnly(await legendsBody()),
	search: findOne(
		{
			description: "The hunt on now",
			href: "/return-of-the-legends",
			keywords: ["Legends"],
			name: LEGENDS,
		},
		async () => (await publicHunt()) !== null
	),
};
