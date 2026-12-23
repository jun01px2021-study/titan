"use client";

// Beside the waves (#1618): the mission's settings, its support, and its checks
// and file. The column stays in view and scrolls by itself. With no room beside
// the waves they come first, and the settings open from a button as a drawer.

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { SlidersHorizontalIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { MapPicture } from "@/components/servers/map-picture";
import type { Mission } from "@/lib/mvm/mission";

import { CheckIcon, worstOf } from "./check-notes";
import { ChecksPanel } from "./checks-panel";
import { useMissionScene } from "./mission-scene";
import { MissionSettings, mapLabel, SettingsCard } from "./settings-card";
import { SupportCard } from "./support-card";

/** Tailwind's `lg`, from where the page has two columns. */
const BESIDE = "(min-width: 64rem)";

const subscribeBeside = (onChange: () => void) => {
	const query = window.matchMedia(BESIDE);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
};

/** Whether there is room for a column beside the waves. */
export function useBeside(): boolean {
	return useSyncExternalStore(
		subscribeBeside,
		() => window.matchMedia(BESIDE).matches,
		() => false
	);
}

interface MissionProps {
	mission: Mission;
	onChange: (mission: Mission) => void;
}

/** The mission in one line, which opens its settings from the bottom. */
export function MissionDrawer({ mission, onChange }: MissionProps) {
	const [open, setOpen] = useState(false);
	const { checks } = useMissionScene();
	const level = worstOf(
		checks.filter(
			({ entryId, field, spawnId, waveId }) =>
				(field === "map" || field === "extra") &&
				!(entryId || spawnId || waveId)
		)
	);
	const about = [
		mission.map.trim() ? mapLabel(mission.map) : "No map",
		`$${mission.startingCurrency || 0} to start`,
	].join(", ");
	return (
		<>
			<button
				aria-haspopup="dialog"
				className="flex min-h-14 min-w-0 items-center gap-3 rounded-xl bg-card p-2 pr-4 text-left transition-colors hover:bg-tint-strong focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
				data-mission-button=""
				onClick={() => setOpen(true)}
				type="button"
			>
				<MapPicture
					className="aspect-video w-18 shrink-0 rounded-lg"
					map={mission.map}
				/>
				<span className="grid min-w-0 flex-1">
					<span className="truncate font-semibold text-sm">
						{mission.name.trim() || "Untitled mission"}
					</span>
					<span className="truncate text-muted-foreground text-xs">
						{about}
					</span>
				</span>
				{level ? <CheckIcon level={level} /> : null}
				<span className="sr-only">Mission settings</span>
				<SlidersHorizontalIcon className="size-5 shrink-0 text-muted-foreground" />
			</button>
			<BottomSheet onOpenChange={setOpen} open={open} title="Mission settings">
				<SheetBody className="px-4 pt-1 pb-6">
					<div className="@container">
						<MissionSettings mission={mission} onChange={onChange} />
					</div>
				</SheetBody>
			</BottomSheet>
		</>
	);
}

/** The column beside the waves; under them it has no settings of its own. */
export function MissionSide({
	beside,
	mission,
	onChange,
}: MissionProps & {
	/** Whether it stands beside the waves (`useBeside`). */
	beside: boolean;
}) {
	return (
		<aside
			aria-label="Mission"
			className="@container min-w-0 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-4.5rem)] lg:overflow-y-auto lg:rounded-xl"
			data-mission-side=""
		>
			<div className="grid min-w-0 grid-cols-1 gap-4">
				{beside ? <SettingsCard mission={mission} onChange={onChange} /> : null}
				<SupportCard
					entries={mission.missions}
					onChange={(missions) => onChange({ ...mission, missions })}
				/>
				<ChecksPanel mission={mission} />
			</div>
		</aside>
	);
}
