import type { HeldManiacTitle } from "@hype/contracts/titles";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { FlameIcon } from "lucide-react";

import { TimeAgo } from "@/components/social/time-ago";

/**
 * The Maniac titles a player holds (#779): most active in a game mode, as a
 * class or overall. In the sidebar only when there is one.
 */
export function ProfileManiacCard({ titles }: { titles: HeldManiacTitle[] }) {
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle className="flex items-center gap-1.5">
					<FlameIcon aria-hidden className="size-3.5 text-brand" />
					Maniac titles
				</CardTitle>
			</CardHeader>
			<CardContent>
				<ul className="space-y-1.5">
					{titles.map((title) => (
						<li
							className="flex items-baseline justify-between gap-3 text-sm"
							key={title.id}
						>
							<span className="min-w-0 truncate font-medium">{title.name}</span>
							<span className="shrink-0 text-muted-foreground text-xs">
								since <TimeAgo date={title.since} />
							</span>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	);
}
