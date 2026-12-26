import type { Route } from "next";
import Link from "next/link";

/**
 * Above the map library: how many maps that servers play have no picture, so
 * players see a grey card (titantf/titan#2192). Their names open below it.
 * They come from the pools, so some are not in the library. Nothing when every
 * map has one.
 */
export function MapsWithoutPicture({ maps }: { maps: readonly string[] }) {
	if (maps.length === 0) {
		return null;
	}
	return (
		<details className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
			<summary className="cursor-pointer">
				{maps.length === 1
					? "1 map in rotation has no picture"
					: `${maps.length} maps in rotation have no picture`}
			</summary>
			<ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
				{maps.map((map) => (
					<li className="min-w-0" key={map}>
						<Link
							className="break-all underline-offset-4 hover:underline"
							href={`/maps/${encodeURIComponent(map)}` as Route}
						>
							{map}
						</Link>
					</li>
				))}
			</ul>
		</details>
	);
}
