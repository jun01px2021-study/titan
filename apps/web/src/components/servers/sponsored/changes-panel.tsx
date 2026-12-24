"use client";

import type { SponsoredChange } from "@hype/contracts/sponsored-server-panel";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";

/** What the owner and co-admins did, the newest first. */
export function SponsoredChangesPanel({
	changes,
}: {
	changes: readonly SponsoredChange[];
}) {
	return (
		<Panel aria-label="Recent changes">
			<PanelTitle
				hint="Everything done on this page. Titan staff see it too."
				title="Recent changes"
			/>
			{changes.length > 0 ? (
				<ul className="mt-2">
					{changes.map((change) => (
						<li className="py-2 text-sm" key={change.id}>
							<p className="break-words">
								<span className="font-medium">{change.by}</span> {change.text}
							</p>
							<p className="text-muted-foreground text-xs">
								<RelativeTime date={change.at} />
							</p>
						</li>
					))}
				</ul>
			) : (
				<p className="mt-2 text-muted-foreground text-sm">
					Nothing was changed yet.
				</p>
			)}
		</Panel>
	);
}
