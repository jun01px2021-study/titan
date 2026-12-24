"use client";

// The open squad's settings over its wave (#1951), with the squads before and
// after it one press away.

import { Dialog } from "@hype/ui/components/dialog";
import type { ReactNode } from "react";

import type { Wave, WaveSpawn } from "@/lib/mvm/mission";
import { tabsOf } from "@/lib/mvm/settings-tabs";

import { useMissionScene } from "./mission-scene";
import { PieceProvider } from "./piece";
import {
	lineOf,
	SettingsPanel,
	useOpenSettings,
	useShown,
} from "./settings-dialog";
import { advancedIn } from "./spawner-fields";
import { useSquadTitle } from "./squad-card";
import { advancedSquad, SquadFields } from "./squad-fields";

const OWN_TAB = { advanced: true, label: "Squad" };

function SquadPanel({
	actions,
	index,
	onChange,
	onWaveChange,
	spawn,
	wave,
}: {
	actions: ReactNode;
	index: number;
	onChange: (spawn: WaveSpawn) => void;
	onWaveChange: (wave: Wave) => void;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { checks, mission } = useMissionScene();
	const { open, tab } = useOpenSettings();
	const title = useSquadTitle(wave, spawn);
	const count = wave.spawns.length;
	return (
		<SettingsPanel
			actions={actions}
			advanced={advancedSquad(spawn) + advancedIn(spawn.spawner, mission.map)}
			checks={checks.filter((check) => check.spawnId === spawn.id)}
			count={count}
			id={spawn.id}
			index={index}
			line={() => lineOf(`spawn:${spawn.id}`)}
			onStep={(to) => open(wave.spawns[to]?.id ?? spawn.id, tab)}
			onTab={(next) => open(spawn.id, next)}
			place={`Squad ${index + 1} of ${Math.max(count, index + 1)} in this wave`}
			tab={tab}
			tabs={tabsOf(spawn.spawner, OWN_TAB)}
			title={title}
			what="squad"
		>
			<SquadFields
				onChange={onChange}
				onWaveChange={onWaveChange}
				spawn={spawn}
				wave={wave}
			/>
		</SettingsPanel>
	);
}

export function SquadSettings({
	actions,
	onChange,
	onWaveChange,
	wave,
}: {
	actions: (spawn: WaveSpawn, index: number) => ReactNode;
	onChange: (spawn: WaveSpawn) => void;
	/** For a change that another squad of the wave is part of. */
	onWaveChange: (wave: Wave) => void;
	wave: Wave;
}) {
	const { id, open: openSettings } = useOpenSettings();
	const close = () => openSettings(null);
	const { index, item: spawn, open } = useShown(wave.spawns, id, close);
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					close();
				}
			}}
			open={open}
		>
			{spawn ? (
				<PieceProvider id={spawn.id} kind="spawn">
					<SquadPanel
						actions={actions(spawn, index)}
						index={index}
						onChange={onChange}
						onWaveChange={onWaveChange}
						spawn={spawn}
						wave={wave}
					/>
				</PieceProvider>
			) : null}
		</Dialog>
	);
}
