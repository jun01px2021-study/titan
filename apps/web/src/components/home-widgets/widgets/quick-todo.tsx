"use client";

import { NEWS_TODO, type NewsTodoKind } from "@hype/contracts/whats-new";
import { Button } from "@hype/ui/components/button";
import {
	ArrowLeftRightIcon,
	CalendarHeartIcon,
	ClockIcon,
	CoinsIcon,
	DropletsIcon,
	GiftIcon,
	type LucideIcon,
	MapIcon,
	PackageIcon,
	ScrollTextIcon,
	SparklesIcon,
	SproutIcon,
	TreePineIcon,
	TrophyIcon,
	UserPlusIcon,
	UsersIcon,
	WheatIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { type ComponentType, useState } from "react";

import { useFarmActions } from "@/components/arcade/farm/use-farm";
import {
	checkInNote,
	useFortuneActions,
} from "@/components/arcade/fortune/use-fortune";
import type { DailyTaskKey } from "@/components/progression/types";
import {
	DAILIES_KEY,
	useClaimAll,
	type WaitingReward,
} from "@/components/progression/use-claim-all";
import { useNews } from "@/hooks/use-news";
import { useT } from "@/i18n/provider";
import { NEWS_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";

import { WidgetThumb } from "../widget-card";
import { useWidgetRoomy } from "../widget-roomy";
import { type TodoActionProps, TodoButton, TodoLink } from "./quick-button";
import { type QuickTodo, quickTodos, TODO_ROWS } from "./quick-model";
import { useOnePress } from "./use-one-press";

const QuickContract = dynamic(
	() => import("./quick-contract").then((m) => m.QuickContract),
	{ ssr: false }
);

function FarmCheckIn(props: TodoActionProps) {
	const { checkIn } = useFarmActions();
	return (
		<TodoButton {...props} label="Check in" run={() => checkIn.mutateAsync()} />
	);
}

/** All of the tank, over every crop that needs it. */
function FarmWater(props: TodoActionProps) {
	const { water } = useFarmActions();
	return (
		<TodoButton
			{...props}
			label="Water"
			run={() => water.mutateAsync({ amount: "all" })}
		/>
	);
}

/** Every ripe crop, one after the other: a harvest is one bed. */
function FarmHarvest(props: TodoActionProps) {
	const { harvest } = useFarmActions();
	const all = async () => {
		let { state } = await harvest.mutateAsync({});
		for (let left = state.beds; state.canHarvest && left > 0; left -= 1) {
			// biome-ignore lint/performance/noAwaitInLoops: each harvest answers with what is still ripe
			({ state } = await harvest.mutateAsync({}));
		}
	};
	return <TodoButton {...props} label="Harvest" run={all} />;
}

/** The game says what the bonus gave on its own screen, so here a toast does. */
function FortuneCheckIn(props: TodoActionProps) {
	const { checkIn } = useFortuneActions();
	return (
		<TodoButton
			{...props}
			label="Check in"
			run={async () =>
				toast.success(checkInNote(await checkIn.mutateAsync(undefined)))
			}
		/>
	);
}

/** The ids of these "!" are the keys of the rewards. */
const rewardsOf = ({ ids, kind }: QuickTodo): WaitingReward[] =>
	ids.map((id) =>
		kind === "weekly-reward"
			? { key: id as WeeklyKey, kind: "week" }
			: { key: id as DailyTaskKey, kind: "task" }
	);
type WeeklyKey = Extract<WaitingReward, { kind: "week" }>["key"];

function DailiesClaim(props: TodoActionProps) {
	const claim = useClaimAll(DAILIES_KEY);
	return (
		<TodoButton
			{...props}
			label="Claim"
			run={() => claim.mutateAsync(rewardsOf(props.todo))}
		/>
	);
}

/** What one press does here; every other kind opens its page. */
const IN_PLACE: Partial<Record<NewsTodoKind, ComponentType<TodoActionProps>>> =
	{
		"contract-reward": QuickContract,
		"daily-reward": DailiesClaim,
		"farm-check-in": FarmCheckIn,
		"farm-harvest": FarmHarvest,
		"farm-water": FarmWater,
		"fortune-check-in": FortuneCheckIn,
		"weekly-reward": DailiesClaim,
	};

const ICONS: Record<NewsTodoKind, LucideIcon> = {
	"advent-door": CalendarHeartIcon,
	"contract-reward": ScrollTextIcon,
	"daily-reward": GiftIcon,
	"farm-check-in": SproutIcon,
	"farm-harvest": WheatIcon,
	"farm-water": DropletsIcon,
	"fortune-check-in": CoinsIcon,
	"guild-invite": UsersIcon,
	"guild-request": UserPlusIcon,
	"item-offer": PackageIcon,
	"mission-changes": MapIcon,
	"post-ending": ClockIcon,
	"santa-gift": GiftIcon,
	"sleigh-route": TreePineIcon,
	"titan-plus": SparklesIcon,
	"trade-offer": ArrowLeftRightIcon,
	"weekly-reward": TrophyIcon,
};

function TodoRow({ one, todo }: TodoActionProps) {
	const t = useT();
	const Action = IN_PLACE[todo.kind];
	const count = todo.ids.length;
	return (
		<li className="flex items-center gap-3">
			<WidgetThumb icon={ICONS[todo.kind]} />
			<p className="min-w-0 flex-1 text-sm leading-snug">
				{t(NEWS_TODO[todo.kind].text)}
				{count > 1 ? (
					<span className="text-muted-foreground tabular-nums"> ({count})</span>
				) : null}
			</p>
			{Action ? <Action one={one} todo={todo} /> : <TodoLink todo={todo} />}
		</li>
	);
}

/** Ready for you: what the "!" marks are for, done from here (#2049). */
export function QuickTodos() {
	const t = useT();
	const todos = quickTodos(useNews());
	const one = useOnePress(NEWS_KEY);
	const roomy = useWidgetRoomy();
	const [all, setAll] = useState(false);
	if (todos.length === 0) {
		return null;
	}
	return (
		<div className="space-y-2">
			<h3 className="font-semibold text-sm">{t("Ready for you")}</h3>
			<ul className="space-y-2">
				{(all ? todos : todos.slice(0, TODO_ROWS)).map((todo) => (
					<TodoRow key={todo.kind} one={one} todo={todo} />
				))}
			</ul>
			{!all && todos.length > TODO_ROWS ? (
				<Button
					className={roomy ? "h-11 w-full" : "w-full"}
					onClick={() => setAll(true)}
					size="sm"
					variant="ghost"
				>
					{t("Show all ({count})", { count: todos.length })}
				</Button>
			) : null}
		</div>
	);
}
