/**
 * What each share card shows, from the same API answers the pages read.
 * Pure (bun-tested in models.test.ts): the routes load the data and the
 * pictures, the cards (cards.tsx, thread-card.tsx, server-card.tsx) draw
 * these. The profile's share picture is the Titan 3 ID card (#967).
 */
import { plainText } from "@hype/contracts/colour-codes";
import type { ThreadDetail } from "@hype/contracts/forum";
import { formatSerial, type ItemHistory } from "@hype/contracts/item-history";
import { normalizeQuality, qualityColor } from "@hype/contracts/items";

import { headLabel } from "@/components/bounty-heads/head-text";
import { brandCardStill } from "@/components/items/brand-cards/spec";
import { locationOf } from "@/components/servers/locations";
import {
	coverOf,
	modeCover,
	modeOf,
	thumbnailsByMap,
} from "@/components/servers/modes";
import type { ServerDetailResponse } from "@/components/servers/server-detail";
import { serverName } from "@/components/servers/utils";

import { clampText, countOf, hexColor } from "./text";

/** Longest title an alt text carries. */
const ALT_TITLE = 120;

export interface ItemCardModel {
	alt: string;
	/** The item's art: a site path (/assets/..., /art/...) or URL. */
	image: string;
	name: string;
	owners: string;
	quality: string;
	/** CSS colour of the quality (unknown qualities are Common grey). */
	qualityColor: string;
	serial: string;
	type: string;
}

/** One copy of an item: art on its quality colour, name, type, serial, owners. */
export function itemCard(history: ItemHistory): ItemCardModel {
	const { item } = history;
	// The picture stays the generic trophy: a head is drawn in the browser.
	const name = history.head ? headLabel(history.head) : plainText(item.name);
	const quality = normalizeQuality(item.quality) ?? item.quality;
	const serial = formatSerial(history.serial);
	const owners = countOf(history.stats.owners, "owner");
	return {
		alt: `${clampText(`${quality} ${name}`, ALT_TITLE)} ${serial} on titan.tf: ${item.type}, ${owners}`,
		// titan.tf's own cards share as their drawn card (as the page does).
		image: brandCardStill(item.image, item.name) ?? item.image,
		name,
		owners,
		quality,
		qualityColor: qualityColor(item.quality),
		serial,
		type: item.type,
	};
}

export interface ThreadCardModel {
	alt: string;
	author: { avatar: string | null; name: string };
	/** The thread's first tag (its category on the forum), null without one. */
	category: { color: string | null; name: string } | null;
	replies: string;
	title: string;
}

/** A forum thread: title, category, author and reply count. */
export function threadCard({ thread }: ThreadDetail): ThreadCardModel {
	const [tag] = thread.tags;
	const replies = countOf(thread.comments, "reply", "replies");
	const where = tag ? ` in ${tag.name}` : "";
	return {
		alt: `"${clampText(thread.title, ALT_TITLE)}" by ${thread.author.name}${where} on the titan.tf forum, ${replies}`,
		author: { avatar: thread.author.avatar || null, name: thread.author.name },
		category: tag ? { color: hexColor(tag.color), name: tag.name } : null,
		replies,
		title: thread.title,
	};
}

export interface ServerCardModel {
	alt: string;
	/** The map's picture: a staff thumbnail URL or a site path. */
	cover: string;
	live: boolean;
	/** The map as the server names it ("Orange Transport Alpha3"), null when unknown. */
	map: string | null;
	/** The mode's cover (public/servers/covers), when `cover` is missing or too small. */
	modeCover: string;
	name: string;
	players: number;
	/** "SEA, Hong Kong": the region and where the machine is. */
	region: string;
	slots: number;
}

/**
 * A game server: name, map, region and players now / slots. `thumbnail` is
 * the staff thumbnail of its map (`GET /api/servers/maps/info/:map`), if any.
 */
export function serverCard(
	{ server }: ServerDetailResponse,
	thumbnail: string | null = null
): ServerCardModel {
	const { state } = server;
	const map = state?.map || null;
	const mapTitle = state?.mapName || map;
	const place = locationOf(server.countryId)?.label;
	const region = [server.region, place].filter(Boolean).join(", ");
	const players = state?.players ?? 0;
	const slots = state?.slots ?? 0;
	const name = serverName(server);
	const thumbnails = thumbnailsByMap(
		map && thumbnail ? [{ map, thumbnailUrl: thumbnail }] : []
	);
	const facts = [
		mapTitle,
		server.live ? `${players}/${slots} players` : "offline",
		region,
	].filter(Boolean);
	return {
		alt: `${clampText(name, ALT_TITLE)}, a Team Fortress 2 server on titan.tf: ${facts.join(", ")}`,
		cover: coverOf(server, thumbnails),
		live: server.live,
		modeCover: modeCover(modeOf(server).key),
		map: mapTitle,
		name,
		players,
		region,
		slots,
	};
}
