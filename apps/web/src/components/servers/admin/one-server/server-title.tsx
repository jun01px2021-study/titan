import type { StaffServerPlace } from "@hype/contracts/staff-server-place";

import { Flag } from "@/components/core/flag";

import { placeFlag } from "../server-place";

/** Flag and name, the page title of one game server. */
export function ServerTitle({ place }: { place: StaffServerPlace }) {
	return (
		<span className="wrap-anywhere inline-flex items-center gap-2">
			<Flag className="h-4 w-6" code={placeFlag(place)} />
			{place.name}
		</span>
	);
}
