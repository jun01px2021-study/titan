"use client";

// Where a kept weapon dropped (#1652): "Taken from a Giant Soldier on Coal
// Town, mission Crash Course, wave 4", with the map's picture. The server
// names the map and the mission (@hype/contracts item-details, `from`) and
// says which of them have a page to link to.
import type { WeaponFrom } from "@hype/contracts/item-details";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { MapPicture } from "@/components/servers/map-picture";
import { mapHref } from "@/components/servers/rotation-model";
import { missionTimesHref } from "@/components/stats/mission-times";

import { itemPreviewHandle } from "./preview/handle";

const VOWEL = /^[aeiou]/i;
const ARTICLE = /^(?:an?|the)\s/i;

/** Who had it, when the robot has no name of its own. */
const NAMELESS: Record<string, string> = {
	giant: "Giant robot",
	legend: "Legend",
	robot: "Robot",
};

const withArticle = (name: string): string => {
	if (ARTICLE.test(name)) {
		return name;
	}
	return `${VOWEL.test(name) ? "an" : "a"} ${name}`;
};

/** "Taken from a Giant Soldier": the line up to the map. */
export function takenFrom(source: string, carrier: string | null): string {
	if (source === "find") {
		return "Found while playing";
	}
	if (carrier) {
		// A Legend's name is a name; a robot's says what it is.
		return `Taken from ${source === "legend" ? carrier : withArticle(carrier)}`;
	}
	const kind = NAMELESS[source];
	if (!kind) {
		return "Dropped";
	}
	return `Taken from a ${source === "legend" ? kind : kind.toLowerCase()}`;
}

/** "Giant Soldier on Coal Town, wave 4", for a small card. */
export function weaponFromShort(
	source: string,
	{ carrier, map, wave }: WeaponFrom
): string {
	const who = carrier ?? NAMELESS[source] ?? "Dropped";
	return [
		`${source === "find" ? "Found" : who} on ${map.title}`,
		wave === null ? "" : `, wave ${wave}`,
	].join("");
}

const closePopover = () => {
	if (itemPreviewHandle.isOpen) {
		itemPreviewHandle.close();
	}
};

// Plain functions: a choice between a typed link and nothing in one expression
// is a union too complex for TypeScript (TS2590).
function mapPage(name: string | null | undefined): Route | null {
	if (!name) {
		return null;
	}
	return mapHref(name);
}

function missionPage(id: string | null | undefined): Route | null {
	if (!id) {
		return null;
	}
	return missionTimesHref(id);
}

/** A name that leads to its page, or the name alone without one. */
function PageName({
	href,
	name,
	tip,
}: {
	href: Route | null;
	name: string;
	tip: boolean;
}) {
	return href ? (
		<Link
			className={cn(
				"rounded-sm underline underline-offset-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-1",
				tip
					? "text-[#ebe2ca] decoration-[#ebe2ca]/40 focus-visible:outline-[#99ccff]"
					: "text-foreground decoration-muted-foreground/50 focus-visible:outline-ring"
			)}
			href={href}
			onClick={closePopover}
		>
			{name}
		</Link>
	) : (
		<span className={tip ? "text-[#ebe2ca]" : "text-foreground"}>{name}</span>
	);
}

/** The whole line with the map's picture; `tip` on the hover card's panel. */
export function WeaponFromLine({
	from: { carrier, map, mission, server, wave },
	source,
	tip,
}: {
	from: WeaponFrom;
	source: string;
	tip: boolean;
}) {
	return (
		<div
			className={cn(
				"mt-1.5 text-xs",
				tip
					? "grid justify-items-center gap-1.5 text-[#a49a8a]"
					: "flex items-center gap-2.5 text-muted-foreground"
			)}
		>
			{map.name ? (
				<MapPicture
					className={cn(
						"shrink-0 rounded",
						tip ? "h-[72px] w-32" : "h-[45px] w-20"
					)}
					cover={map.picture ?? undefined}
					map={map.name}
				/>
			) : null}
			<p className="min-w-0">
				{takenFrom(source, carrier)} on{" "}
				<PageName href={mapPage(map.name)} name={map.title} tip={tip} />
				{mission ? (
					<>
						, mission{" "}
						<PageName
							href={missionPage(mission.id)}
							name={mission.name}
							tip={tip}
						/>
					</>
				) : null}
				{wave === null ? null : `, wave ${wave}`}
				{server ? `, on ${server}` : null}.
			</p>
		</div>
	);
}
