"use client";

// Staff take a run off the MvM records, or put it back (#1831). A file of its
// own: players never load it.
import { Button } from "@hype/ui/components/button";

import { ReasonDialog } from "@/components/core/reason-dialog";
import { useMarketAction } from "@/components/market/use-market-action";
import { api } from "@/lib/api-client";

export function MarkRun({ id, valid }: { id: string; valid: boolean }) {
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
