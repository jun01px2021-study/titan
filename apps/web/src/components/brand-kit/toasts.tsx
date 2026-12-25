"use client";

import { creditsToastIcon } from "@/components/core/credits-toast";
import { taskDoneToast } from "@/components/progression/task-toast";
import { rewardToast } from "@/components/social/feedback";
import { toast } from "@/lib/toast";

/**
 * The brand kit's toast board: one button per kind of toast the site shows,
 * each firing the real toast with sample content, so the one toast design
 * can be seen in every case. The toasts with art load their parts on click.
 */
const SAMPLES: { label: string; show: () => void }[] = [
	{ label: "Task completed", show: () => taskDoneToast(30) },
	{
		label: "Daily reward",
		show: () => rewardToast({ gems: 3, streak: 4, task: "comment" }),
	},
	{
		label: "Credits",
		show: () =>
			toast.success("Sold for $12.50 credits", { icon: creditsToastIcon }),
	},
	{
		label: "Level up",
		show: () =>
			import("@/components/seasons/level-up").then((m) =>
				m.showLevelUp(20, 5, 19)
			),
	},
	{
		label: "Tier up",
		show: () =>
			import("@/components/battlepass/tier-up").then((m) =>
				m.showTierUp(10, {
					number: 5,
					startsAt: new Date().toISOString(),
				})
			),
	},
	{
		label: "Coin struck",
		show: () =>
			Promise.all([
				import("@/components/achievements/catalog"),
				import("@/components/achievements/struck"),
			]).then(
				([
					{
						ACHIEVEMENTS: [coin],
					},
					m,
				]) => {
					if (coin) {
						m.showCoinStruck(coin, 2);
					}
				}
			),
	},
	{
		label: "Year of service",
		show: () =>
			import("@/components/achievements/struck").then((m) =>
				m.showServiceYear(3)
			),
	},
	{
		label: "Community goal",
		show: () =>
			import("@/components/community/milestone-toast").then((m) =>
				m.showMilestone(
					{
						kind: "credits",
						paidToYou: true,
						percent: 100,
						reached: true,
						reward: "$5.00 credits",
					},
					"Weekly goal"
				)
			),
	},
	{
		label: "Notification",
		show: () =>
			import("@/components/notify/system-notice").then((m) =>
				m.showSystemNotice({
					category: "trading",
					href: "/trading",
					message:
						"A player wants to trade 2 keys for your Strange Rocket Launcher.",
					title: "Trade offer received",
					type: "trade.offer",
				})
			),
	},
	{ label: "Copied", show: () => toast.success("Link copied") },
	{ label: "Saved", show: () => toast.success("Settings saved") },
	{
		label: "Info",
		show: () => toast.info("Your loadout syncs to the game on the next map."),
	},
	{
		label: "Warning",
		show: () =>
			toast.warning("Steam is slow to answer", {
				description: "Your inventory may be a few minutes behind.",
			}),
	},
	{
		label: "Error",
		show: () => toast.error("Could not collect the reward. Try again."),
	},
	{
		label: "Undo",
		show: () => {
			const id = toast.info("Post hidden", {
				action: { label: "Undo", onClick: () => toast.dismiss(id) },
			});
		},
	},
	{
		label: "Loading",
		show: () => {
			const id = toast.loading("Saving your loadout");
			setTimeout(() => toast.success("Loadout saved", { id }), 1500);
		},
	},
	{
		label: "Progress",
		show: () => import("./sample-progress").then((m) => m.showProgress()),
	},
];

export function ToastBoard() {
	return (
		<div className="flex flex-wrap gap-2">
			{SAMPLES.map((s) => (
				<button
					className="rounded-full bg-tint px-3 py-1.5 font-medium text-sm transition-colors hover:bg-tint-strong"
					key={s.label}
					onClick={s.show}
					type="button"
				>
					{s.label}
				</button>
			))}
		</div>
	);
}
