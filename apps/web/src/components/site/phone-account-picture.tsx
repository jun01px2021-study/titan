"use client";

import { PlayerPicture } from "@/components/player/player-picture";
import type { Me } from "@/lib/types";

/** The phone bar's own account picture (#1604), loaded only when signed in. */
export function PhoneAccountPicture({ me }: { me: Me }) {
	return (
		<PlayerPicture
			className="size-8"
			player={{
				avatar: me.user.image,
				flair: me.flair,
				name: me.user.name,
				steamId: me.user.steamId,
			}}
		/>
	);
}
