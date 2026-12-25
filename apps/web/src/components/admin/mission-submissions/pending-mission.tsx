"use client";

// A mission that waits, ready to read and answer in the list (#2002): its map,
// waves and checks, what its maker wrote, the staff vote, and the buttons to
// set where it plays, test it or ask for changes. It loads on screen.
import type { MissionSubmissionRow } from "@hype/contracts/mission-submissions";
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

import { Panel } from "@/components/admin/kit/surface";
import { useSeen } from "@/components/admin/kit/use-seen";

import { MissionHead, MissionMaker } from "./mission-head";

const PendingDecide = dynamic(
	() => import("./pending-decide").then((m) => m.PendingDecide),
	{ loading: () => <Skeleton className="h-80 rounded-xl" />, ssr: false }
);

export function PendingMission({ row }: { row: MissionSubmissionRow }) {
	const { ref, seen } = useSeen<HTMLDivElement>();
	return (
		<div ref={ref}>
			<Panel className="grid gap-5">
				<div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
					<MissionHead row={row} />
					<MissionMaker row={row} />
				</div>
				<PendingDecide id={row.id} seen={seen} />
			</Panel>
		</div>
	);
}
