"use client";

// The open mission (#919, #1303): the waves as a strip, the picked wave below
// it, the mission's settings and support, and its checks and file beside them.
// Every change goes through one history, for undo and redo (#1618).

import { withFix } from "@hype/contracts/mvm/check-fix";
import { useMemo, useState } from "react";

import type { PieceRef } from "@/lib/mvm/clipboard";
import { waveAfterStep } from "@/lib/mvm/history";
import {
	type Mission,
	newWave,
	type Wave,
	withNewIds,
} from "@/lib/mvm/mission";
import type { Check } from "@/lib/mvm/mission-checks";
import { withNeededRafmod, withRafmodNeed } from "@/lib/mvm/rafmod-need";
import { insertAfter, moveItem } from "@/lib/mvm/reorder";
import { withStockBases } from "@/lib/mvm/robot-picks";

import { CheckedField, CheckFixProvider } from "./check-notes";
import { ChecksPanel } from "./checks-panel";
import { EditBar } from "./edit-bar";
import { MissionSceneProvider, useSceneOf } from "./mission-scene";
import { PieceToolsProvider, usePressedPiece, useReveal } from "./piece";
import { PresetTargetProvider } from "./preset-source";
import { SettingsCard } from "./settings-card";
import { SupportCard } from "./support-card";
import { useEditKeys } from "./use-edit-keys";
import { useMissionClipboard } from "./use-mission-clipboard";
import { useMissionHistory } from "./use-mission-history";
import { WavePanel } from "./wave-panel";
import { WaveStrip } from "./wave-strip";

export function MissionEditor({
	mission: opened,
	onChange,
}: {
	mission: Mission;
	onChange: (next: Mission) => void;
}) {
	const mission = useMemo(() => withNeededRafmod(opened), [opened]);
	const scene = useSceneOf(mission);
	const [picked, setPicked] = useState<string | null>(null);
	const [said, setSaid] = useState("");
	const history = useMissionHistory(mission, onChange);
	const { waves } = mission;
	const change = (next: Mission) =>
		history.change(withRafmodNeed(mission, withStockBases(mission, next)));
	const fix = (check: Check) => {
		if (check.fix) {
			change(withFix(mission, check, check.fix));
		}
	};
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
	const show = (after: Mission | null, words: string) => {
		if (after) {
			setPicked(waveAfterStep(mission, after, wave?.id) ?? null);
			setSaid(words);
		}
	};
	const undo = () => show(history.undo(), "Undone.");
	const redo = () => show(history.redo(), "Redone.");
	const reveal = useReveal();
	const pressed = usePressedPiece();
	const clipboard = useMissionClipboard({
		change,
		mission,
		onDone: (waveId, piece) => {
			setPicked(waveId ?? null);
			reveal(piece);
		},
		place: pressed.get,
		waveId: wave?.id,
	});
	/** On the pressed piece; false leaves the key for marked text. */
	const onPressed = (act: (pieces: readonly PieceRef[]) => void) => {
		const piece = pressed.get();
		if (!piece || window.getSelection()?.isCollapsed === false) {
			return false;
		}
		act([piece]);
		return true;
	};
	useEditKeys({
		copy: () => onPressed(clipboard.copy),
		cut: () => onPressed(clipboard.cut),
		redo,
		undo,
	});
	return (
		<MissionSceneProvider value={scene}>
			<CheckFixProvider value={fix}>
				<PresetTargetProvider mission={mission} onChange={change}>
					<PieceToolsProvider value={clipboard}>
						<div
							className="flex min-w-0 flex-col gap-4"
							{...history.typing}
							{...pressed.on}
						>
							<p className="sr-only" role="status">
								{said}
							</p>
							<EditBar
								canRedo={history.canRedo}
								canUndo={history.canUndo}
								onPaste={clipboard.paste}
								onRedo={redo}
								onUndo={undo}
							/>
							<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
								<div className="grid min-w-0 grid-cols-1 gap-6">
									<section
										aria-label="Waves"
										className="grid min-w-0 grid-cols-1 gap-4"
									>
										<CheckedField field="waves">
											<WaveStrip
												onAdd={() => add(newWave(), waves.length - 1)}
												onOrder={setWaves}
												onSelect={setPicked}
												selected={wave?.id}
												waves={waves}
											/>
										</CheckedField>
										{wave ? (
											<WavePanel
												count={waves.length}
												index={at}
												key={wave.id}
												onChange={(next) =>
													setWaves(
														waves.map((other) =>
															other.id === wave.id ? next : other
														)
													)
												}
												onDuplicate={() => add(withNewIds(wave), at)}
												onMove={(to) => {
													setPicked(wave.id);
													setWaves(moveItem(waves, at, to));
												}}
												onRemove={() => {
													setPicked(
														(waves[at + 1] ?? waves[at - 1])?.id ?? null
													);
													setWaves(
														waves.filter((other) => other.id !== wave.id)
													);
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
						</div>
					</PieceToolsProvider>
				</PresetTargetProvider>
			</CheckFixProvider>
		</MissionSceneProvider>
	);
}
