"use client";

// The waves of a mission sent in: what each one sends, as the Mission Maker's
// robot pictures, with its robots, tanks and credits in words. A button opens
// its robots one by one, dressed and in 3D (#1961).
import type { MissionSubmissionDetail } from "@hype/contracts/mission-submissions";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";

import { Fold } from "@/components/core/fold";
import { FaceTally } from "@/components/mvm/robot-face";
import { importPop } from "@/lib/mvm/pop-import";
import { tallyFaces } from "@/lib/mvm/squad";

import { waveText } from "./submission-text";

const MAX_FACES = 12;

const RobotGallery = dynamic(
	() => import("@/components/mvm/robot-gallery").then((m) => m.RobotGallery),
	{ loading: () => <Skeleton className="h-48" />, ssr: false }
);

export function WavePreview({
	detail,
}: {
	detail: Pick<MissionSubmissionDetail, "map" | "popfile" | "waveList">;
}) {
	const { map, popfile, waveList } = detail;
	// The pictures come from the file; without them the words still stand.
	const { mission, tallies } = useMemo(() => {
		const read = importPop(popfile, { map });
		return read.ok
			? {
					mission: read.mission,
					tallies: read.mission.waves.map((wave) =>
						tallyFaces(wave.spawns, read.mission.templates)
					),
				}
			: { mission: null, tallies: [] };
	}, [map, popfile]);
	const [open, setOpen] = useState(false);
	return (
		<div className="grid min-w-0 gap-3">
			<Fold limit={640}>
				<ol className="grid gap-3 sm:grid-cols-2">
					{waveList.map((wave, at) => {
						const tally = tallies[at] ?? [];
						return (
							<li
								className="grid content-start gap-2 rounded-lg bg-muted/50 p-3 text-sm"
								// biome-ignore lint/suspicious/noArrayIndexKey: a wave is its number
								key={at}
							>
								<p className="font-medium">Wave {at + 1}</p>
								{tally.length > 0 ? (
									<FaceTally max={MAX_FACES} tally={tally} />
								) : null}
								<p className="text-muted-foreground text-xs">
									{waveText(wave)}
								</p>
							</li>
						);
					})}
				</ol>
			</Fold>
			{mission ? (
				<Button
					aria-expanded={open}
					className="justify-self-start pointer-coarse:h-11 max-sm:h-11"
					onClick={() => setOpen(!open)}
					variant="secondary"
				>
					{open ? "Close the robots" : "Look at the robots"}
				</Button>
			) : null}
			{mission && open ? <RobotGallery mission={mission} /> : null}
		</div>
	);
}
