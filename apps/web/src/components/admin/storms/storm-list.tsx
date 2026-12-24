"use client";

import type { StaffStorm, StaffStorms } from "@hype/contracts/overcharge-storm";
import { Badge } from "@hype/ui/components/badge";

import { ConfirmButton } from "@/components/core/confirm-button";
import { SettingsCard } from "@/components/core/setting-controls";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatUtcLong, formatViewerLong } from "@/lib/utc";

import { useStormChange } from "./use-staff-storms";

const STATE: Record<
	StaffStorm["state"],
	{ label: string; variant: "default" | "outline" | "secondary" }
> = {
	cancelled: { label: "Cancelled", variant: "outline" },
	over: { label: "Over", variant: "outline" },
	running: { label: "On now", variant: "default" },
	upcoming: { label: "Planned", variant: "secondary" },
};

const minutesOf = (storm: StaffStorm) =>
	Math.round((Date.parse(storm.endsAt) - Date.parse(storm.startsAt)) / 60_000);

function StormRow({ storm }: { storm: StaffStorm }) {
	const change = useStormChange();
	// UTC first, so the server's text and the first one here are the same.
	const dateTime = useHydrated() ? formatViewerLong : formatUtcLong;
	const starts = dateTime(storm.startsAt);
	const running = storm.state === "running";
	const { label, variant } = STATE[storm.state];
	return (
		<li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
			<div className="min-w-0 flex-1 basis-56 space-y-0.5">
				<p className="font-medium text-sm tabular-nums">{starts}</p>
				<p className="text-muted-foreground text-xs">
					{minutesOf(storm)} minutes,{" "}
					{storm.byStaff ? "started by staff" : "from the plan"}
				</p>
			</div>
			<Badge variant={variant}>{label}</Badge>
			{running || storm.state === "upcoming" ? (
				<ConfirmButton
					busy={change.isPending}
					confirmLabel={running ? "End it" : "Cancel Storm"}
					description={
						running
							? "It stops on every Titan server within about a minute."
							: `The Storm of ${starts} will not start. Players who were told about it get no second message.`
					}
					destructive
					label={`${running ? "End" : "Cancel"} the Storm of ${starts}`}
					onConfirm={() =>
						change.mutate({ id: storm.id, kind: "cancel", running })
					}
					title={running ? "End this Storm now?" : "Cancel this Storm?"}
				>
					{running ? "End now" : "Cancel"}
				</ConfirmButton>
			) : null}
		</li>
	);
}

/** The Storms of the last 7 days, the planned ones, and one more on request. */
export function StormListCard({
	settings,
	storms,
}: Pick<StaffStorms, "settings" | "storms">) {
	const change = useStormChange();
	return (
		<SettingsCard
			action={
				<ConfirmButton
					busy={change.isPending}
					confirmLabel="Start a Storm"
					description={`It begins in 10 minutes on every Titan server and lasts ${settings.minutes} minutes. Players with Storm reminders on are told now.`}
					onConfirm={() => change.mutate({ kind: "start" })}
					title="Start an Overcharge Storm?"
					variant="default"
				>
					Start a Storm
				</ConfirmButton>
			}
			description="Planned Storms and those of the last 7 days. One you start begins after 10 minutes, so players can join."
			id="storms-list"
			title="Storms"
		>
			{storms.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					No Storm is planned, and none ran in the last 7 days.
				</p>
			) : (
				<ul className="divide-y">
					{storms.map((storm) => (
						<StormRow key={storm.id} storm={storm} />
					))}
				</ul>
			)}
		</SettingsCard>
	);
}
