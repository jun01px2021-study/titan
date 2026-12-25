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

import { invalidText, modsText, versionText } from "./mission-times";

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
		<div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-normal text-muted-foreground text-xs">
			{invalid ? (
				<span>
					<b className="text-foreground">Invalid</b>: {invalidText(invalid)}
				</span>
			) : null}
			{facts.length > 0 ? <span>{facts.join(", ")}</span> : null}
			{staff ? <MarkRun id={id} valid={invalid !== undefined} /> : null}
		</div>
	);
}
