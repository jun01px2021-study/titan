"use client";

// What a WaveSpawn or support mission sends (#919): a robot, a tank, or a
// Squad / RandomChoice / Mob / SentryGun block kept as it was imported.

import { Button } from "@hype/ui/components/button";
import { BotIcon, TruckIcon } from "lucide-react";

import { newBot, newTank, type Spawner, type Tank } from "@/lib/mvm/mission";

import { BotFields } from "./bot-fields";
import { KvField, TextField } from "./fields";

function TankFields({
	onChange,
	tank,
}: {
	onChange: (tank: Tank) => void;
	tank: Tank;
}) {
	const set = (patch: Partial<Tank>) => onChange({ ...tank, ...patch });
	return (
		<div className="grid gap-4">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<TextField
					label="Health"
					numeric
					onChange={(health) => set({ health })}
					value={tank.health}
				/>
				<TextField
					label="Speed"
					numeric
					onChange={(speed) => set({ speed })}
					placeholder="75"
					value={tank.speed}
				/>
				<TextField
					label="Name"
					onChange={(name) => set({ name })}
					placeholder="tankboss"
					value={tank.name}
				/>
				<TextField
					hint="The map's tank path to start on"
					label="Starting path node"
					onChange={(startNode) => set({ startNode })}
					placeholder="boss_path_1"
					value={tank.startNode}
				/>
				<TextField
					label="Skin"
					numeric
					onChange={(skin) => set({ skin })}
					placeholder="0"
					value={tank.skin}
				/>
			</div>
			<KvField
				hint="OnKilledOutput, OnBombDroppedOutput and rafmod's tank keys."
				label="Other keys"
				nodes={tank.extra}
				onChange={(extra) => set({ extra })}
			/>
		</div>
	);
}

export function SpawnerFields({
	allowTank,
	onChange,
	spawner,
}: {
	allowTank: boolean;
	onChange: (spawner: Spawner | null) => void;
	spawner: Spawner | null;
}) {
	const kind = spawner?.kind ?? null;
	return (
		<div className="grid gap-3">
			<div className="flex flex-wrap items-center gap-1.5">
				<Button
					aria-pressed={kind === "bot"}
					onClick={() => {
						if (kind !== "bot") {
							onChange(newBot());
						}
					}}
					size="sm"
					variant={kind === "bot" ? "default" : "outline"}
				>
					<BotIcon data-icon="inline-start" />
					Robot
				</Button>
				{allowTank ? (
					<Button
						aria-pressed={kind === "tank"}
						onClick={() => {
							if (kind !== "tank") {
								onChange(newTank());
							}
						}}
						size="sm"
						variant={kind === "tank" ? "default" : "outline"}
					>
						<TruckIcon data-icon="inline-start" />
						Tank
					</Button>
				) : null}
				{spawner?.kind === "raw" ? (
					<span className="text-muted-foreground text-xs">
						{spawner.node.key} kept as written
					</span>
				) : null}
			</div>
			{spawner?.kind === "bot" ? (
				<BotFields bot={spawner} onChange={onChange} />
			) : null}
			{spawner?.kind === "tank" ? (
				<TankFields onChange={onChange} tank={spawner} />
			) : null}
			{spawner?.kind === "raw" ? (
				<KvField
					hint="Squads and random choices are edited as KeyValues for now."
					label="Spawner"
					nodes={[spawner.node]}
					onChange={(nodes) => {
						const [node] = nodes;
						onChange(node ? { ...spawner, node } : null);
					}}
					rows={8}
				/>
			) : null}
		</div>
	);
}
