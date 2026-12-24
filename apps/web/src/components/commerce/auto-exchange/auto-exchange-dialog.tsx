"use client";

// Turning the automatic exchange on or changing it (#243): the rule first,
// then a second step that says what will happen and when. Nothing is saved
// before that step is confirmed.

import {
	type AutoExchangeRequest,
	type AutoExchangeView,
	gemsAboveKeep,
	hourLabel,
	nextScheduledExchange,
	ruleWords,
	WEEKDAY_NAMES,
} from "@hype/contracts/auto-exchange";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { type ReactNode, useState } from "react";

import {
	CurrencyAmount,
	CurrencyText,
} from "@/components/core/currency-amount";
import { useFormErrors } from "@/hooks/use-form-errors";
import { formatClockTime, formatDateTimeZoned } from "@/lib/format";

import {
	AUTO_IDS,
	type AutoForm,
	errorsOf,
	formOf,
	ruleOfForm,
	wholeGems,
} from "./form";
import { useSaveAutoExchange } from "./use-auto-exchange";

type TurnOn = Extract<AutoExchangeRequest, { on: true }>;

/** What the player is asked to agree to. */
interface Asked {
	/** The first scheduled time; null for a rule that waits for gems. */
	first: Date | null;
	request: TurnOn;
}

const KINDS = [
	{ label: "Every week", value: "weekly" },
	{ label: "Every day", value: "daily" },
	{ label: "When I have enough gems", value: "threshold" },
] as const;

const WEEKDAYS = WEEKDAY_NAMES.map((label, day) => ({
	label,
	value: String(day),
}));

/** Every hour of Titan's clock, with the time on the player's own beside it. */
const hourOptions = (now: Date) =>
	Array.from({ length: 24 }, (_, hour) => ({
		label: hourLabel(hour),
		note: formatClockTime(nextScheduledExchange({ hour, kind: "daily" }, now)),
		value: String(hour),
	}));

function Line({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="space-y-0.5 px-4 py-3">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="text-sm">{children}</dd>
		</div>
	);
}

function Terms({ asked, gems }: { asked: Asked; gems: number }) {
	const { first, request } = asked;
	const { keep, rateCents, rule } = request;
	const waits = rule.kind === "threshold" && gems < rule.threshold;
	const now = waits ? 0 : gemsAboveKeep(gems, keep);
	return (
		<dl className="divide-y divide-border/60 rounded-xl bg-tint">
			<Line label="When">
				<CurrencyText>{`${ruleWords(rule)}.`}</CurrencyText>{" "}
				{first
					? `First time: ${formatDateTimeZoned(first)}.`
					: "We look every 5 minutes and convert at most once an hour."}
			</Line>
			<Line label="What">
				{keep > 0 ? (
					<>
						All gems above the <CurrencyAmount amount={keep} currency="gems" />{" "}
						you keep become credits.
					</>
				) : (
					"All your gems become credits."
				)}{" "}
				<CurrencyAmount amount={1} currency="gems" /> gives{" "}
				<CurrencyAmount amount={rateCents} currency="credits" />, the same as
				the button.
			</Line>
			<Line label="With the gems you have now">
				{now > 0 ? (
					<>
						<CurrencyAmount amount={now} currency="gems" /> would become{" "}
						<CurrencyAmount amount={now * rateCents} currency="credits" />
						{rule.kind === "threshold" ? ", within a few minutes." : "."}
					</>
				) : (
					"Nothing would be converted yet."
				)}
			</Line>
			<Line label="Good to know">
				A conversion cannot be undone. You get a notification each time, and you
				can turn this off here whenever you like.
			</Line>
		</dl>
	);
}

function RuleFields({
	errors,
	form,
	set,
}: {
	errors: ReturnType<typeof useFormErrors>;
	form: AutoForm;
	set: (change: Partial<AutoForm>) => void;
}) {
	const [hours] = useState(() => hourOptions(new Date()));
	if (form.kind === "threshold") {
		return (
			<div className="space-y-1.5">
				<Label htmlFor={AUTO_IDS.threshold}>Convert when I have</Label>
				<Input
					autoComplete="off"
					id={AUTO_IDS.threshold}
					inputMode="numeric"
					onChange={(e) => {
						set({ threshold: e.target.value });
						errors.clear(AUTO_IDS.threshold);
					}}
					value={form.threshold}
					{...errors.invalid(AUTO_IDS.threshold)}
				/>
				{errors.error(AUTO_IDS.threshold)}
				<p className="text-muted-foreground text-xs">Gems, or more.</p>
			</div>
		);
	}
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			{form.kind === "weekly" ? (
				<div className="space-y-1.5">
					<Label htmlFor={AUTO_IDS.weekday}>Day (UTC)</Label>
					<OptionSelect
						id={AUTO_IDS.weekday}
						onValueChange={(weekday) => set({ weekday })}
						options={WEEKDAYS}
						value={form.weekday}
					/>
				</div>
			) : null}
			<div className="space-y-1.5">
				<Label htmlFor={AUTO_IDS.hour}>Time</Label>
				<OptionSelect
					id={AUTO_IDS.hour}
					onValueChange={(hour) => set({ hour })}
					options={hours}
					value={form.hour}
				/>
			</div>
		</div>
	);
}

function Setup({
	close,
	gems,
	view,
}: {
	close: () => void;
	gems: number;
	view: AutoExchangeView;
}) {
	const errors = useFormErrors();
	const save = useSaveAutoExchange(close);
	const [form, setForm] = useState(() => formOf(view.setting));
	const [asked, setAsked] = useState<Asked | null>(null);
	const set = (change: Partial<AutoForm>) =>
		setForm((before) => ({ ...before, ...change }));
	const on = view.setting?.status === "on";

	const ask = () => {
		const rule = ruleOfForm(form);
		setAsked({
			first:
				rule.kind === "threshold"
					? null
					: nextScheduledExchange(rule, new Date()),
			request: {
				keep: wholeGems(form.keep) ?? 0,
				on: true,
				rateCents: view.rateCents,
				rule,
			},
		});
	};

	if (asked) {
		return (
			<div className="space-y-4">
				<DialogHeader>
					<DialogTitle>
						{on ? "Change automatic exchange?" : "Turn on automatic exchange?"}
					</DialogTitle>
					<DialogDescription>
						This happens without asking you again.
					</DialogDescription>
				</DialogHeader>
				<Terms asked={asked} gems={gems} />
				<DialogFooter>
					<Button
						disabled={save.isPending}
						onClick={() => setAsked(null)}
						variant="outline"
					>
						Back
					</Button>
					<Button
						busy={save.isPending}
						onClick={() =>
							save.mutate(asked.request, { onError: () => setAsked(null) })
						}
					>
						{on ? "Save changes" : "Turn on"}
					</Button>
				</DialogFooter>
			</div>
		);
	}
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={errors.onSubmit(ask, () => errorsOf(form))}
		>
			<DialogHeader>
				<DialogTitle>Automatic exchange</DialogTitle>
				<DialogDescription>
					Turns your gems into credits by itself. You see what will happen
					before it is turned on.
				</DialogDescription>
			</DialogHeader>
			<div className="space-y-1.5">
				<Label htmlFor={AUTO_IDS.kind}>Convert my gems</Label>
				<OptionSelect
					id={AUTO_IDS.kind}
					onValueChange={(kind) => set({ kind })}
					options={KINDS}
					value={form.kind}
				/>
			</div>
			<RuleFields errors={errors} form={form} set={set} />
			<div className="space-y-1.5">
				<Label htmlFor={AUTO_IDS.keep}>Always keep at least</Label>
				<Input
					autoComplete="off"
					id={AUTO_IDS.keep}
					inputMode="numeric"
					onChange={(e) => {
						set({ keep: e.target.value });
						errors.clear(AUTO_IDS.keep);
						errors.clear(AUTO_IDS.threshold);
					}}
					value={form.keep}
					{...errors.invalid(AUTO_IDS.keep)}
				/>
				{errors.error(AUTO_IDS.keep)}
				<p className="text-muted-foreground text-xs">
					These gems stay yours. You have{" "}
					<CurrencyAmount amount={gems} currency="gems" /> now.
				</p>
			</div>
			<DialogFooter>
				<Button onClick={close} type="button" variant="outline">
					Cancel
				</Button>
				<Button type="submit">Continue</Button>
			</DialogFooter>
		</form>
	);
}

export function AutoExchangeDialog({
	gems,
	onOpenChange,
	open,
	view,
}: {
	gems: number;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	view: AutoExchangeView;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<Setup close={() => onOpenChange(false)} gems={gems} view={view} />
			</DialogContent>
		</Dialog>
	);
}
