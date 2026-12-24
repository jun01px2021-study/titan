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
import { Button } from "@hype/ui/components/button";

import { ReasonDialog } from "@/components/core/reason-dialog";
import { useMarketAction } from "@/components/market/use-market-action";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { roleOf } from "@/lib/staff-role";

import { invalidText, modsText, versionText } from "./mission-times";

/** A run of the board: one that counts, or one without a rank. */
export type BoardRun = Omit<MissionTimeRow, "rank"> & {
	invalid?: MissionInvalid;
	rank: number | null;
};

function MarkRun({ id, valid }: { id: string; valid: boolean }) {
	const mark = useMarketAction(
		(reason: string, attempt) =>
			api.post(
				`/api/admin/mission-runs/${id}/valid`,
				{ reason, valid },
				attempt
			),
		{
			success: () =>
				valid
					? "The run counts again. The records show it within a minute."
					: "The run is invalid. The records show it within a minute.",
		}
	);
	return (
		<ReasonDialog
			confirmLabel={valid ? "Mark valid" : "Mark invalid"}
			description={
				valid
					? "It counts for the records, best times and star times again."
					: "It stays saved, but no longer counts for the records, best times and star times. XP the players got for it stays theirs."
			}
			destructive={!valid}
			onConfirm={(reason) => mark.mutate(reason)}
			title={valid ? "Mark this run valid?" : "Mark this run invalid?"}
			trigger={<Button busy={mark.isPending} size="xs" variant="ghost" />}
		>
			{valid ? "Mark valid" : "Mark invalid"}
		</ReasonDialog>
	);
}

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
