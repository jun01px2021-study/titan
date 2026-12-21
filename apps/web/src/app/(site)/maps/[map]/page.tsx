import { MAP_NAME_RE } from "@hype/contracts/maps-limits";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { loadMap } from "@/components/map-db/detail/load-map";
import { MapPage } from "@/components/map-db/detail/map-page";
import { MODE_LABEL } from "@/components/map-db/mode-meta";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { describe, pageMetadata } from "@/lib/seo";
import {
	isThinMap,
	mapDescription,
	mapImage,
	mapNode,
} from "@/lib/seo-schema-workshop";

type Params = Promise<{ map: string }>;

/**
 * The page's map (loadMap is cached per request: metadata and page share one
 * read); a name that cannot be a map or a map the API does not know is a 404.
 */
async function loadFromParams(params: Params) {
	let map: string;
	try {
		map = decodeURIComponent((await params).map);
	} catch {
		notFound();
	}
	const loaded = MAP_NAME_RE.test(map) ? await loadMap(map) : null;
	if (!loaded) {
		notFound();
	}
	return loaded;
}

const mapPath = (name: string) => `/maps/${encodeURIComponent(name)}`;

export async function generateMetadata({
	params,
}: {
	params: Params;
}): Promise<Metadata> {
	const { detail } = await loadFromParams(params);
	const shot = mapImage(detail);
	return pageMetadata({
		description: describe(mapDescription(detail, MODE_LABEL[detail.mode])),
		image: shot
			? {
					alt: detail.title,
					url: shot.url,
					...(shot.width > 0 && shot.height > 0
						? { height: shot.height, width: shot.width }
						: {}),
				}
			: undefined,
		// Never played, never rated and no write-up: nothing a search needs.
		noindex: isThinMap(detail),
		path: mapPath(detail.name),
		title: `${detail.title} · Maps`,
	});
}

export default async function MapRoute({ params }: { params: Params }) {
	const { detail, rotating, servers } = await loadFromParams(params);
	return (
		<>
			<JsonLd
				data={[
					mapNode(detail, MODE_LABEL[detail.mode]),
					breadcrumbList([
						{ name: "Maps", path: "/maps" },
						{ name: detail.title, path: mapPath(detail.name) },
					]),
				]}
			/>
			<MapPage detail={detail} rotating={rotating} servers={servers} />
		</>
	);
}
