"use client";

import { hasRole } from "@hype/auth/role-rank";
import { Button } from "@hype/ui/components/button";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import { CalendarClockIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { api } from "@/lib/api-client";

import type { MapsResponse } from "../types";
import { AddMapsDialog, MAPS_KEY } from "./map-dialogs";
import { MapLibraryView } from "./map-library-view";
import { MapRequestsView } from "./map-requests-view";
import { NextUpdateDialog } from "./next-update-dialog";

type MapsTab = "library" | "requests";

/** Address bar state of the page (values equal to these are left out of it). */
const DEFAULTS = {
	page: "1",
	q: "",
	sort: "newest",
	status: "open",
	tab: "requests",
	thumb: "all",
	type: "all",
};

const tabOf = (value: string): MapsTab =>
	value === "library" ? "library" : "requests";

/**
 * Admin > Servers > Maps: the players' map requests (status chips with counts,
 * type, search, newest or oldest first) and the map library (search, the "no
 * thumbnail" filter, three orders). Mods read both; changing the library needs
 * admin, as the API does.
 */
export function MapsAdmin({ role }: { role: string }) {
	const canEdit = hasRole(role, "admin");
	const [filters, setFilters] = useUrlFilters(DEFAULTS);
	const [adding, setAdding] = useState(false);
	const [scheduling, setScheduling] = useState(false);
	const tab = tabOf(filters.tab);
	// The public list, which browsers may keep for five minutes: `no-store` so a
	// map added a second ago is in the grid.
	const maps = useQuery({
		enabled: tab === "library",
		queryFn: () =>
			api.get<MapsResponse>(
				"/api/servers/maps",
				{ scope: "all" },
				{ cache: "no-store" }
			),
		queryKey: MAPS_KEY,
	});

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Tabs
					onValueChange={(value) =>
						// Search and order belong to one list: a new tab starts clean.
						setFilters({ q: "", sort: "newest", tab: tabOf(String(value)) })
					}
					value={tab}
				>
					<TabsList>
						<TabsTrigger value="requests">Map requests</TabsTrigger>
						<TabsTrigger value="library">Map library</TabsTrigger>
					</TabsList>
				</Tabs>
				{canEdit ? (
					<div className="flex flex-wrap gap-2">
						<Button onClick={() => setScheduling(true)} variant="secondary">
							<CalendarClockIcon data-icon="inline-start" />
							Next update
						</Button>
						{tab === "library" ? (
							<Button onClick={() => setAdding(true)}>
								<PlusIcon data-icon="inline-start" />
								Add maps
							</Button>
						) : null}
					</div>
				) : null}
			</div>
			{tab === "requests" ? (
				<MapRequestsView filters={filters} setFilters={setFilters} />
			) : (
				<MapLibraryView
					canEdit={canEdit}
					filters={filters}
					maps={maps}
					onAdd={() => setAdding(true)}
					setFilters={setFilters}
				/>
			)}
			{canEdit ? (
				<>
					<AddMapsDialog onOpenChange={setAdding} open={adding} />
					<NextUpdateDialog onOpenChange={setScheduling} open={scheduling} />
				</>
			) : null}
		</div>
	);
}
