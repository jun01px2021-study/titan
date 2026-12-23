"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";

import { DropAction } from "./card-actions";
import { PinButton, ScoreBody, TierStamp } from "./contract-card";
import { CountdownRing } from "./countdown-ring";
import { heldContracts } from "./hub-board";
import { displayState } from "./hub-model";
import { KindTab, kindVars, Stars } from "./kind-meta";
import { RewardRow } from "./reward-row";
import { RuleDetails } from "./rule-details";
import { TaskBar } from "./task-bar";
import { TimeStrip } from "./time-strip";
import type { ContractsHub, HubActions, HubContract } from "./types";

type Light = "none" | "ready" | "running";

const LIGHT: Record<Light, string> = {
	none: "border-2 border-muted-foreground/60",
	ready: "bg-success",
	running: "border-[3px] border-success",
};

/** The heading of the panel and its light: empty, a ring, or a full dot. */
function PanelHeading({
	id,
	light,
	title,
}: {
	id: string;
	light: Light;
	title: string;
}) {
	return (
		<h2
			className="flex items-center gap-2.5 pb-3 font-display font-extrabold text-xl uppercase leading-none sm:text-2xl"
			id={id}
		>
			{title}
			<span
				aria-hidden="true"
				className={cn("size-4 shrink-0 rounded-full sm:size-5", LIGHT[light])}
			/>
		</h2>
	);
}

/** The contract the player holds, across the whole page. */
function HeldCard({
	actions,
	contract,
	credits,
	nowMs,
}: {
	actions: HubActions;
	contract: HubContract;
	credits: number;
	nowMs: number;
}) {
	const state = displayState(contract, nowMs);
	const ready = state === "ready";
	const pending = actions.pending.includes(contract.id);
	const title = contract.name;
	return (
		<li className="space-y-3" style={kindVars(contract.kind)}>
			<article
				aria-label={title}
				className={cn(
					"relative overflow-hidden rounded-2xl bg-card ring-2",
					ready ? "ring-success/60" : "ring-(--kind)/50",
					state === "late" && "ring-destructive/60"
				)}
			>
				<div className="absolute top-2 right-2 z-10">
					<PinButton contract={contract} onPin={actions.onPin} title={title} />
				</div>
				<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pr-12 pl-4 sm:pl-6">
					<KindTab contract={contract} />
					<Stars level={contract.tier ? 0 : contract.level} />
					<TierStamp contract={contract} />
				</div>
				<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-5 px-4 pt-3 pb-5 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] lg:gap-x-8">
					<div className="space-y-4 self-start max-lg:col-span-2">
						<div>
							<h3 className="text-balance font-display font-extrabold text-3xl uppercase leading-none sm:text-4xl">
								{title}
							</h3>
							{contract.author ? (
								<p className="mt-1 text-muted-foreground text-sm">
									From {contract.author}
								</p>
							) : null}
						</div>
						{contract.mode === "score" ? (
							<ScoreBody contract={contract} />
						) : (
							<ul className="space-y-3">
								{contract.tasks.map((task) => (
									<TaskBar key={task.id} task={task} wide />
								))}
							</ul>
						)}
					</div>
					<div className="space-y-3 self-stretch lg:border-l lg:pl-8">
						<h4 className="font-display font-extrabold text-xl uppercase leading-none sm:text-2xl">
							Rewards
						</h4>
						<RewardRow big rewards={contract.rewards} />
					</div>
					<CountdownRing
						className="lg:mt-4 lg:mr-6"
						contract={contract}
						nowMs={nowMs}
					/>
				</div>
				<div className="border-t px-4 py-3 sm:px-6">
					<TimeStrip contract={contract} leadless nowMs={nowMs} state={state} />
				</div>
				<RuleDetails className="sm:px-4" contract={contract} />
			</article>
			<div className="flex justify-end">
				{ready ? (
					<Button
						busy={pending}
						className="bg-success text-white hover:bg-success/90 max-sm:w-full"
						onClick={() => actions.onClaim([contract.id])}
						size="lg"
					>
						{pending ? "Claiming…" : "Claim Reward"}
					</Button>
				) : null}
				{ready || contract.dropFeeCents === null ? null : (
					<DropAction
						className="border-destructive text-destructive"
						contract={contract}
						credits={credits}
						label="Giving up?"
						onDrop={actions.onDrop}
						title={title}
						variant="outline"
					/>
				)}
			</div>
		</li>
	);
}

/**
 * The top of the board (#1667), the same on its three tabs: the contract the
 * player holds, a finished one first with its claim, or that nothing is taken.
 */
export function ActiveContract({
	actions,
	hub,
	nowMs,
}: {
	actions: HubActions;
	/** The whole hub: a contract of another tab is held here too. */
	hub: ContractsHub;
	nowMs: number;
}) {
	const { ready, running } = heldContracts(hub.contracts, nowMs);
	const groups = [
		{
			id: "ready-contract",
			light: "ready" as const,
			list: ready,
			title: `Ready to Claim (${ready.length})`,
		},
		{
			id: "active-contract",
			light: "running" as const,
			list: running,
			title: "Active Contract",
		},
	].filter(({ list }) => list.length > 0);
	if (groups.length === 0) {
		return (
			<section aria-labelledby="active-contract">
				<PanelHeading
					id="active-contract"
					light="none"
					title="Active Contract"
				/>
				<div className="grid min-h-28 place-items-center rounded-2xl border-2 border-dashed px-4 py-6 text-center sm:min-h-36">
					<p className="font-display font-extrabold text-muted-foreground text-xl uppercase leading-none">
						No contract selected yet
					</p>
				</div>
			</section>
		);
	}
	return groups.map(({ id, light, list, title }) => (
		<section aria-labelledby={id} key={id}>
			<PanelHeading id={id} light={light} title={title} />
			<ul className="space-y-4">
				{list.map((contract) => (
					<HeldCard
						actions={actions}
						contract={contract}
						credits={hub.viewer?.credits ?? 0}
						key={contract.id}
						nowMs={nowMs}
					/>
				))}
			</ul>
		</section>
	));
}
