"use client";

// An Unusual effect on the viewer's own avatar, in the window of its item: what
// the others will see once it is worn (#1897).
import type { FlairMine } from "@hype/contracts/flair";
import { useQuery } from "@tanstack/react-query";

import { FlairPreview } from "@/components/flair/flair-preview";
import { FLAIR_QUERY_KEY } from "@/components/flair/use-my-flair";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

export function UnusualTryOn({ id }: { id: string }) {
	const { data: me } = useMe();
	const flair = useQuery({
		enabled: Boolean(me),
		queryFn: () => api.get<FlairMine>("/api/flair/mine"),
		queryKey: FLAIR_QUERY_KEY,
	});
	const profile = me?.profile;
	if (!profile) {
		return null;
	}
	return (
		<div className="mt-3">
			<FlairPreview
				loadout={{ ...flair.data?.equipped, unusual: id }}
				self={{
					avatar: profile.avatar,
					name: profile.name,
					nameColor: profile.nameColor,
					steamId: profile.steamId,
				}}
			/>
		</div>
	);
}
