import type { MySponsoredServer } from "@hype/contracts/sponsored-server-panel";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { SlidersHorizontalIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { ServerPlaceName } from "../admin/server-place-name";

/** The running servers this person can manage, as owner or co-admin. */
export function MySponsoredServerList({
	items,
}: {
	items: readonly MySponsoredServer[];
}) {
	return (
		<section className="mb-6 space-y-3">
			<h2 className="font-semibold">Servers you manage</h2>
			<div className="grid gap-3 md:grid-cols-2">
				{items.map((server) => (
					<Card key={server.id} size="sm">
						<CardHeader>
							<CardTitle>
								<ServerPlaceName place={server} />
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4">
							<dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
								<dt className="text-muted-foreground">Players</dt>
								<dd className="truncate">
									{server.live
										? `${server.live.players}/${server.live.slots} · ${server.live.map}`
										: "Offline"}
								</dd>
								<dt className="text-muted-foreground">Template</dt>
								<dd className="truncate">{server.templateName ?? "None"}</dd>
								<dt className="text-muted-foreground">You are</dt>
								<dd>{server.role === "owner" ? "Owner" : "Co-admin"}</dd>
							</dl>
							<Link
								aria-label={`Manage ${server.name}`}
								className={buttonVariants({ size: "sm" })}
								href={`/servers/sponsored/manage/${server.id}` as Route}
							>
								<SlidersHorizontalIcon /> Manage
							</Link>
						</CardContent>
					</Card>
				))}
			</div>
		</section>
	);
}
