"use client";

import type {
	Reported,
	ReportedPlayer,
} from "@hype/contracts/admin-report-player";

import { RolePill } from "@/components/admin/kit/status-pill";
import type { Viewer } from "@/components/admin/people/player-actions";
import { PickerShell } from "@/components/admin/pickers/picker-shell";
import {
	PlayerRowButton,
	PlayerSearch,
} from "@/components/admin/pickers/player-search";

import { blockedReason } from "./ban-blocked";

/** Step one for a player the report does not name for certain. */
export function PickReported({
	onOpenChange,
	onPick,
	open,
	reported: { players, typed },
	viewer,
}: {
	onOpenChange: (open: boolean) => void;
	onPick: (player: ReportedPlayer) => void;
	open: boolean;
	reported: Reported;
	viewer: Viewer;
}) {
	return (
		<PickerShell
			description="Pick the player first. The ban window opens in the next step."
			onOpenChange={onOpenChange}
			open={open}
			title="Who is the reported player?"
		>
			{players.length > 0 ? (
				<div className="space-y-1">
					<p className="px-2 font-medium text-muted-foreground text-xs">
						Fits the report
					</p>
					<ul className="max-h-60 space-y-1 overflow-y-auto">
						{players.map((player) => (
							<li key={player.id}>
								<PlayerRowButton
									blocked={blockedReason(player, viewer)}
									note={player.steamId}
									onPick={() => onPick(player)}
									trailing={<RolePill role={player.role} />}
									user={player}
								/>
							</li>
						))}
					</ul>
				</div>
			) : null}
			<PlayerSearch
				blockedReason={(user) => blockedReason(user, viewer)}
				initial={players.length > 0 ? "" : (typed ?? "")}
				onPick={onPick}
				trailing={(user) => <RolePill role={user.role} />}
			/>
		</PickerShell>
	);
}
