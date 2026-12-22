"use client";

// The open mission (#919, #1303): the waves as a strip, the picked wave below
// it, the mission's settings and support, and its checks and file beside them.

import { useState } from "react";

import {
	type Mission,
	newWave,
	type Wave,
	withNewIds,
} from "@/lib/mvm/mission";
import { insertAfter, moveItem } from "@/lib/mvm/reorder";
import { withStockBases } from "@/lib/mvm/robot-picks";

import { ChecksPanel } from "./checks-panel";
import { MissionSceneProvider, useSceneOf } from "./mission-scene";
import { SettingsCard } from "./settings-card";
import { SupportCard } from "./support-card";
import { WavePanel } from "./wave-panel";
import { WaveStrip } from "./wave-strip";

export function MissionEditor({
	mission,
	onChange,
}: {
	mission: Mission;
	onChange: (next: Mission) => void;
}) {
	const scene = useSceneOf(mission);
	const [picked, setPicked] = useState<string | null>(null);
	const { waves } = mission;
	const change = (next: Mission) => onChange(withStockBases(mission, next));
	const setWaves = (next: Wave[]) => change({ ...mission, waves: next });
	const at = Math.max(
		0,
		waves.findIndex((other) => other.id === picked)
	);
	const wave = waves[at];
	const add = (next: Wave, after: number) => {
		setWaves(insertAfter(waves, after, next));
		setPicked(next.id);
	};
	return (
		<MissionSceneProvider value={scene}>
			<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
				<div className="grid min-w-0 grid-cols-1 gap-6">
					<section
						aria-label="Waves"
						className="grid min-w-0 grid-cols-1 gap-4"
					>
						<WaveStrip
							onAdd={() => add(newWave(), waves.length - 1)}
							onOrder={setWaves}
							onSelect={setPicked}
							selected={wave?.id}
							waves={waves}
						/>
						{wave ? (
							<WavePanel
								count={waves.length}
								index={at}
								key={wave.id}
								onChange={(next) =>
									setWaves(
										waves.map((other) => (other.id === wave.id ? next : other))
									)
								}
								onDuplicate={() => add(withNewIds(wave), at)}
								onMove={(to) => {
									setPicked(wave.id);
									setWaves(moveItem(waves, at, to));
								}}
								onRemove={() => {
									setPicked((waves[at + 1] ?? waves[at - 1])?.id ?? null);
									setWaves(waves.filter((other) => other.id !== wave.id));
								}}
								wave={wave}
							/>
						) : null}
					</section>
					<SettingsCard mission={mission} onChange={change} />
					<SupportCard
						entries={mission.missions}
						onChange={(missions) => change({ ...mission, missions })}
					/>
				</div>
				<aside className="min-w-0 lg:sticky lg:top-20">
					<ChecksPanel mission={mission} />
				</aside>
			</div>
		</MissionSceneProvider>
	);
}
