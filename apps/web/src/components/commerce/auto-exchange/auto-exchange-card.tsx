"use client";

// The automatic exchange on the Bank's Exchange page (#243): whether it is
// on, when it runs next, what it did, and the one press that turns it off.

import type {
	AutoExchangeRun,
	AutoExchangeSetting,
	AutoExchangeView,
} from "@hype/contracts/auto-exchange";
import { ruleWords } from "@hype/contracts/auto-exchange";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { Skeleton } from "@hype/ui/components/skeleton";
import { ArrowRightIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
	CurrencyAmount,
	CurrencyText,
} from "@/components/core/currency-amount";
import { formatDateTime, formatDateTimeZoned } from "@/lib/format";

import { AutoExchangeDialog } from "./auto-exchange-dialog";
import { useAutoExchange, useSaveAutoExchange } from "./use-auto-exchange";

/** Notifications link here: `/bank/exchange#auto`. */
const ANCHOR = "auto";
const SHOWN = 3;

/** The card appears after the page's data, too late for the browser's own jump. */
function useJump() {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (window.location.hash === `#${ANCHOR}`) {
			ref.current?.scrollIntoView({ block: "center" });
		}
	}, []);
	return ref;
}

function History({ runs }: { runs: readonly AutoExchangeRun[] }) {
	const [all, setAll] = useState(false);
	if (runs.length === 0) {
		return null;
	}
	return (
		<div className="space-y-1">
			<h3 className="font-medium text-sm">Last automatic exchanges</h3>
			<ul className="divide-y divide-border/60">
				{(all ? runs : runs.slice(0, SHOWN)).map((run) => (
					<li
						className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-2 text-sm"
						key={run.id}
					>
						{run.state === "done" ? (
							<span className="flex items-center gap-1.5">
								<CurrencyAmount amount={run.gems} currency="gems" />
								<ArrowRightIcon
									aria-label="became"
									className="size-3.5 text-muted-foreground"
									role="img"
								/>
								<CurrencyAmount amount={run.creditsCents} currency="credits" />
							</span>
						) : (
							<span className="min-w-0">
								Nothing converted.{" "}
								<CurrencyText>{run.message ?? ""}</CurrencyText>
							</span>
						)}
						<time className="text-muted-foreground text-xs" dateTime={run.at}>
							{formatDateTime(run.at)}
						</time>
					</li>
				))}
			</ul>
			{runs.length > SHOWN ? (
				<Button onClick={() => setAll(!all)} size="sm" variant="ghost">
					{all ? "Show fewer" : "Show more"}
				</Button>
			) : null}
		</div>
	);
}

/** The rule that is on, or the last one, and what comes next. */
function Rule({ setting }: { setting: AutoExchangeSetting }) {
	const { keep, nextRunAt, rule, status } = setting;
	return (
		<div className="space-y-1 rounded-xl bg-tint px-4 py-3 text-sm">
			<p className="font-medium">
				<CurrencyText>{ruleWords(rule)}</CurrencyText>
			</p>
			<p className="text-muted-foreground">
				{keep > 0 ? (
					<>
						Keeps <CurrencyAmount amount={keep} currency="gems" />, converts the
						rest.
					</>
				) : (
					"Converts all your gems."
				)}{" "}
				{status === "on" && nextRunAt
					? `Next: ${formatDateTimeZoned(nextRunAt)}.`
					: null}
				{status === "on" && !nextRunAt
					? "Looks every 5 minutes, converts at most once an hour."
					: null}
			</p>
		</div>
	);
}

function Body({ gems, view }: { gems: number; view: AutoExchangeView }) {
	const [open, setOpen] = useState(false);
	const save = useSaveAutoExchange();
	const { history, setting } = view;
	const status = setting?.status ?? "off";
	return (
		<>
			{status === "paused" ? (
				<Alert>
					<TriangleAlertIcon />
					<AlertTitle>It paused itself</AlertTitle>
					<AlertDescription>
						{setting?.pausedReason} Nothing is converted until you turn it on
						again.
					</AlertDescription>
				</Alert>
			) : null}
			{setting && status !== "off" ? <Rule setting={setting} /> : null}
			<div className="flex flex-wrap gap-2">
				<Button
					onClick={() => setOpen(true)}
					variant={status === "on" ? "secondary" : "default"}
				>
					{status === "on" ? "Change" : "Set up"}
				</Button>
				{status === "off" ? null : (
					<Button
						busy={save.isPending}
						onClick={() => save.mutate({ on: false })}
						variant="outline"
					>
						Turn off
					</Button>
				)}
			</div>
			<History runs={history} />
			<AutoExchangeDialog
				gems={gems}
				onOpenChange={setOpen}
				open={open}
				view={view}
			/>
		</>
	);
}

const STATUS_WORDS = { off: "Off", on: "On", paused: "Paused" } as const;

export function AutoExchangeCard({ gems }: { gems: number }) {
	const ref = useJump();
	const { data, error, refetch } = useAutoExchange();
	return (
		<Card className="scroll-mt-20" id={ANCHOR} ref={ref} size="sm">
			<CardHeader>
				<CardTitle>
					Automatic exchange
					{data ? `: ${STATUS_WORDS[data.setting?.status ?? "off"]}` : null}
				</CardTitle>
				<CardDescription>
					Turns your gems into credits by itself, on a day and time you pick or
					when you have enough.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{data ? <Body gems={gems} view={data} /> : null}
				{!data && error ? (
					<div className="flex flex-wrap items-center gap-3" role="alert">
						<p>Couldn't load your automatic exchange.</p>
						<Button onClick={() => refetch()} size="sm" variant="outline">
							Try again
						</Button>
					</div>
				) : null}
				{data || error ? null : <Skeleton className="h-9 w-28 rounded-lg" />}
			</CardContent>
		</Card>
	);
}
