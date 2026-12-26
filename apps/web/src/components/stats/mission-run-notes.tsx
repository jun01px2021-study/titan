"use client";

// What stands under the players of a run on the MvM records page: why it does
// not count (#1831), its mods and the versions of its weapon lists (#1845), and
// for staff the way to take it off the records or put it back.
import { hasRole } from "@hype/auth/role-rank";
import type {
	MissionInvalid,
	MissionPlayedOn,
	MissionTimeRow,
} from "@hype/contracts/mission-times";
import dynamic from "next/dynamic";

import { useMe } from "@/hooks/use-me";
import { roleOf } from "@/lib/staff-role";

import { modsText, versionText } from "./mission-times";
import { RunInvalid } from "./run-invalid";

/** A run of the board: one that counts, or one without a rank. */
export type BoardRun = Omit<MissionTimeRow, "rank"> & {
	invalid?: MissionInvalid;
	rank: number | null;
};

/** Only staff load the button and its window. */
const MarkRun = dynamic(() => import("./mark-run").then((m) => m.MarkRun), {
	ssr: false,
});

export function RunNotes({
	run,
	x1000,
}: {
	run: MissionPlayedOn & Pick<BoardRun, "id" | "invalid">;
	x1000: boolean;
}) {
	const { data: me } = useMe();
	const staff = Boolean(me && hasRole(roleOf(me), "mod"));
	const { id, invalid } = run;
	const facts = [modsText(run), versionText(run, x1000)].filter(Boolean);
	if (!(invalid || staff) && facts.length === 0) {
		return null;
	}
	return (
		<div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 whitespace-normal text-muted-foreground text-xs">
			{invalid || facts.length > 0 ? (
				<div className="min-w-0 flex-1 space-y-1 max-sm:basis-full">
					{invalid ? <RunInvalid invalid={invalid} /> : null}
					{facts.length > 0 ? <p>{facts.join(", ")}</p> : null}
				</div>
			) : null}
			{staff ? (
				<div className="sm:ml-auto">
					<MarkRun id={id} valid={invalid !== undefined} />
				</div>
			) : null}
		</div>
	);
}
