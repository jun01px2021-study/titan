"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { FilterReset } from "@/components/admin/kit/controls";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { api } from "@/lib/api-client";

import { ANY, AnySelect } from "./game-api/any-select";
import { EVENT_VIEW, eventInput } from "./game-api/event-view";
import { EventsCard } from "./game-api/events-card";
import { SyncCard } from "./game-api/sync-card";
import type { RegistryServer } from "./game-api/types";

// Staff view of the game API v1 (`/api/game/v1/admin/*`, docs/game/ARCHITECTURE.md §8).

/**
 * Pick a server (or all): its sync status, then the event audit. The server
 * (`?server=`) and the filters of the audit are in the address, so a reload,
 * Back and a shared link keep them.
 */
export function GameApiPanel() {
	const servers = useQuery({
		queryFn: () =>
			api.get<{ items: RegistryServer[] }>("/api/servers/admin/registry"),
		queryKey: ["servers", "admin", "registry"],
	});
	const [view, setView] = useUrlFilters(EVENT_VIEW, IN_PLACE);
	const { serverId } = eventInput(view);
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-muted-foreground text-sm">Server</span>
				<AnySelect
					anyLabel="All servers"
					className="w-72"
					label="Server"
					onChange={(server) => setView({ server })}
					options={(servers.data?.items ?? []).map((s) => ({
						label: s.label || s.address,
						value: s.id,
					}))}
					value={serverId ?? ANY}
				/>
				<FilterReset />
				{servers.error ? (
					<Button onClick={() => servers.refetch()} size="sm" variant="ghost">
						Couldn't load servers, retry
					</Button>
				) : null}
			</div>
			{serverId ? <SyncCard serverId={serverId} /> : null}
			<EventsCard onView={setView} view={view} />
		</div>
	);
}
