"use client";

import { hasRole } from "@hype/auth/role-rank";
import { Button } from "@hype/ui/components/button";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import { CalendarClockIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { MAP_ADMIN_PAGES, type MapAdminTab } from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";
import { api } from "@/lib/api-client";

import type { MapsResponse } from "../types";
import { AddMapsDialog, MAPS_KEY } from "./map-dialogs";
import { MapLibraryView } from "./map-library-view";
import { MapRequestsView } from "./map-requests-view";
import { NextUpdateDialog } from "./next-update-dialog";

const TABS = Object.keys(MAP_ADMIN_PAGES) as MapAdminTab[];

/** Address bar state of each list (values equal to these are left out of it). */
const REQUEST_DEFAULTS = { q: "", sort: "newest", status: "open", type: "all" };
const LIBRARY_DEFAULTS = { q: "", sort: "newest", thumb: "all" };

function RequestsTab() {
	const [filters, setFilters] = useUrlFilters(REQUEST_DEFAULTS, IN_PLACE);
	return <MapRequestsView filters={filters} setFilters={setFilters} />;
}

function LibraryTab({
	canEdit,
	onAdd,
}: {
	canEdit: boolean;
	onAdd: () => void;
}) {
	const [filters, setFilters] = useUrlFilters(LIBRARY_DEFAULTS, IN_PLACE);
	// The public list, which browsers may keep for five minutes: `no-store` so a
	// map added a second ago is in the grid.
	const maps = useQuery({
		queryFn: () =>
			api.get<MapsResponse>(
				"/api/servers/maps",
				{ scope: "all" },
				{ cache: "no-store" }
			),
		queryKey: MAPS_KEY,
	});
	return (
		<MapLibraryView
			canEdit={canEdit}
			filters={filters}
			maps={maps}
			onAdd={onAdd}
			setFilters={setFilters}
		/>
	);
}

/**
 * Admin > Servers > Maps: the players' map requests (status chips with counts,
 * type, search, newest or oldest first) and the map library (search, the "no
 * thumbnail" filter, three orders), a page each. Mods read both; changing the
 * library needs admin, as the API does.
 */
export function MapsAdmin({ role }: { role: string }) {
	const canEdit = hasRole(role, "admin");
	const [tab, select] = usePageTab(MAP_ADMIN_PAGES, "requests", "Admin");
	const [adding, setAdding] = useState(false);
	const [scheduling, setScheduling] = useState(false);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Tabs
					onValueChange={(value) => select(value as MapAdminTab)}
					value={tab}
				>
					<TabsList>
						{TABS.map((key) => (
							<TabsTrigger key={key} value={key}>
								{MAP_ADMIN_PAGES[key].label}
							</TabsTrigger>
						))}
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
				<RequestsTab />
			) : (
				<LibraryTab canEdit={canEdit} onAdd={() => setAdding(true)} />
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
