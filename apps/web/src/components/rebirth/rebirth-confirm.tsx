"use client";

import type { RebirthPlan, RebirthStatus } from "@hype/contracts/rebirth";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Spinner } from "@hype/ui/components/spinner";
import { ArrowRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { LevelNum } from "@/components/core/num";

import { RebirthMark } from "@/components/rebirth/rebirth-mark";

function Level({
	children,
	count,
	label,
}: {
	children: ReactNode;
	count: number;
	label: string;
}) {
	return (
		<div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
			<span className="text-muted-foreground text-xs">{label}</span>
			<span className="flex items-center gap-1.5 font-display font-extrabold text-2xl tabular-nums leading-none">
				<RebirthMark count={count} size="md" />
				{children}
			</span>
		</div>
	);
}

function Lines({ children, title }: { children: ReactNode; title: string }) {
	return (
		<div className="space-y-1.5">
			<h3 className="font-semibold text-sm">{title}</h3>
			<ul className="list-disc space-y-1 pl-4 text-muted-foreground text-sm marker:text-muted-foreground/60">
				{children}
			</ul>
		</div>
	);
}

/**
 * The confirm step: the level before and after, what resets, what stays and
 * what the player gets. A dialog on a desktop; on a phone the shared dialog
 * is a drawer from the bottom, at most half the screen, with the buttons
 * pinned (drawer-phone.css).
 */
export function RebirthConfirm({
	onConfirm,
	onOpenChange,
	open,
	pending,
	plan,
	status,
}: {
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	pending: boolean;
	plan: RebirthPlan;
	status: RebirthStatus;
}) {
	const steps = plan.to - status.count;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{steps === 1 ? "Rebirth now?" : `Rebirth ${steps} times now?`}
					</DialogTitle>
					<DialogDescription>You can't undo a rebirth.</DialogDescription>
				</DialogHeader>
				<div className="flex items-center gap-2 rounded-xl bg-tint-strong px-3 py-3">
					<Level count={status.count} label="Your level now">
						<LevelNum value={status.level} />
					</Level>
					<ArrowRightIcon
						aria-label="becomes"
						className="size-5 shrink-0 text-muted-foreground"
						role="img"
					/>
					<Level count={plan.to} label="After it">
						<LevelNum value={plan.levelAfter} />
					</Level>
				</div>
				<div className="space-y-4">
					<Lines title="What resets">
						<li>
							Your level drops to <LevelNum value={plan.levelAfter} />. It uses{" "}
							<CurrencyAmount amount={plan.spentXp} currency="xp" />.
						</li>
					</Lines>
					<Lines title="What stays">
						<li>
							Your lifetime level (<LevelNum value={status.lifetimeLevel} />
							), lifetime XP and leaderboard place.
						</li>
						<li>Everything you unlocked with a level.</li>
						<li>
							Your items, credits, gems, stats, season level and guild XP.
						</li>
					</Lines>
					<Lines title="What you get">
						<li>{plan.boost}x career XP for good. Season XP stays as it is.</li>
						<li>
							{plan.chests === 1
								? "A Legendary chest."
								: `${plan.chests} Legendary chests.`}
						</li>
						<li>The R{plan.to} mark on your level.</li>
						<li>Level-up rewards again on the way up.</li>
					</Lines>
				</div>
				<DialogFooter className="max-md:flex-row max-md:*:flex-1">
					<Button
						busy={pending}
						onClick={() => onOpenChange(false)}
						variant="outline"
					>
						Cancel
					</Button>
					<Button busy={pending} onClick={onConfirm}>
						{pending ? <Spinner /> : null}
						{steps === 1 ? "Rebirth" : `Rebirth to R${plan.to}`}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
