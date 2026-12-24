"use client";

import { ARTWORKS } from "@hype/contracts/art-pieces";

import { QueryError } from "@/components/site/query-state";

import { ArtworkPanel } from "./artwork-panel";
import { useArt } from "./use-art";

/** Every artwork's jigsaw; a visitor sees them without pieces. */
export function ArtPanels({ signedIn }: { signedIn: boolean }) {
	const query = useArt(signedIn);
	if (query.error && !query.data) {
		return (
			<QueryError
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load your art pieces"
			/>
		);
	}
	return (
		<div className="space-y-6">
			{ARTWORKS.map((artwork) => (
				<ArtworkPanel
					artwork={artwork}
					key={artwork.id}
					progress={query.data?.artworks.find(({ id }) => id === artwork.id)}
				/>
			))}
		</div>
	);
}
