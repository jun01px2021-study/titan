"use client";

// Deciding a ban appeal (/admin/ban-appeals/:number, #1629): accept, shorten or
// deny, each with a reason. The ban changes in the same step, or a staff vote
// starts when somebody else gave the ban.
import {
	type AdminBanAppealDetail,
	BAN_APPEAL_REASON_MAX,
	BAN_APPEAL_REASON_MIN,
	type BanAppealDecideResponse,
	type BanAppealOutcome,
} from "@hype/contracts/admin-ban-appeals";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { useId, useState } from "react";

import { LiftReasonChoice } from "@/components/admin/ban-reviews/review-forms";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import {
	BAN_LENGTHS,
	BAN_UNITS,
	type BanLength,
	type BanUnit,
	banMinutes,
	customLengthProblem,
} from "@/components/admin/people/ban-length";
import { SimpleSelect } from "@/components/admin/simple-select";
import { ViewerDate } from "@/components/core/viewer-date";
import { type FormErrors, useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";

import { useDecideBanAppeal } from "./use-ban-appeals";

/** Every length but permanent: a shortened ban always ends. */
const LENGTHS = BAN_LENGTHS.filter((l) => l.value !== "0");
const WEEK: BanLength = String(7 * 24 * 60);

const POWER = {
	accepted: "accept",
	denied: "deny",
	shortened: "shorten",
} as const satisfies Record<
	BanAppealOutcome,
	keyof AdminBanAppealDetail["can"]
>;

const WORDS: Record<
	BanAppealOutcome,
	{ button: string; done: string; says: string; title: string }
> = {
	accepted: {
		button: "Accept",
		done: "Appeal accepted.",
		says: "The ban is lifted and the player is told.",
		title: "Accept this appeal?",
	},
	denied: {
		button: "Deny",
		done: "Appeal denied. The ban stays.",
		says: "The ban stays as it is and the player is told.",
		title: "Deny this appeal?",
	},
	shortened: {
		button: "Shorten",
		done: "Ban shortened.",
		says: "The ban gets an earlier end and the player is told.",
		title: "Shorten the ban?",
	},
};

const doneText = (outcome: BanAppealOutcome, out: BanAppealDecideResponse) =>
	out.pending
		? "Staff vote started. The vote decides this appeal."
		: WORDS[outcome].done;

interface Length {
	amount: string;
	length: BanLength;
	unit: BanUnit;
}

/** When the shortened ban ends, counted from now. */
function EndsField({
	appeal,
	form,
	id,
	onChange,
	value,
}: {
	appeal: AdminBanAppealDetail;
	form: FormErrors;
	id: string;
	onChange: (value: Length) => void;
	value: Length;
}) {
	const custom = `${id}-custom`;
	const set = (patch: Partial<Length>) => {
		onChange({ ...value, ...patch });
		form.clear(custom);
	};
	const ends = appeal.currentBan?.expiresAt;
	return (
		<Field>
			<FieldLabel htmlFor={`${id}-length`}>Ban ends in</FieldLabel>
			<SimpleSelect
				id={`${id}-length`}
				onChange={(length) => set({ length })}
				options={LENGTHS}
				value={value.length}
			/>
			{value.length === "custom" ? (
				<div className="grid grid-cols-[1fr_auto] gap-2">
					<Input
						aria-label="Custom length"
						className="tabular-nums"
						id={custom}
						inputMode="numeric"
						min={1}
						onChange={(e) => set({ amount: e.target.value })}
						type="number"
						value={value.amount}
						{...form.invalid(custom)}
					/>
					<SimpleSelect
						aria-label="Unit"
						id={`${id}-unit`}
						onChange={(unit) => set({ unit })}
						options={BAN_UNITS}
						value={value.unit}
					/>
				</div>
			) : null}
			{form.error(custom) ?? (
				<FieldDescription>
					Counted from now.
					{ends ? (
						<>
							{" "}
							Without this it ends <ViewerDate at={ends} format="time" />.
						</>
					) : null}
				</FieldDescription>
			)}
		</Field>
	);
}

const NO_LENGTH: Length = { amount: "", length: WEEK, unit: "days" };

function DecideButton({
	appeal,
	outcome,
	root,
}: {
	appeal: AdminBanAppealDetail;
	outcome: BanAppealOutcome;
	root: boolean;
}) {
	const id = useId();
	const reasonId = `${id}-reason`;
	const customId = `${id}-custom`;
	const falseBanId = `${id}-false-ban`;
	const [open, setOpen] = useState(false);
	const [reason, setReason] = useState("");
	const [length, setLength] = useState(NO_LENGTH);
	const [falseBan, setFalseBan] = useState<boolean | null>(null);
	const form = useFormErrors();
	const words = WORDS[outcome];
	const power = appeal.can[POWER[outcome]];
	const shortening = outcome === "shortened";
	// Root ends a running vote with a lift: a false ban gives a strike (#221).
	const asksWhy = outcome === "accepted" && root && appeal.vote?.open === true;
	const decide = useDecideBanAppeal(appeal.number, (out) => {
		setOpen(false);
		setReason("");
		setLength(NO_LENGTH);
		setFalseBan(null);
		toast.success(doneText(outcome, out));
	});
	const send = () =>
		decide.mutate({
			outcome,
			reason: reason.trim(),
			...(asksWhy ? { falseBan: falseBan === true } : {}),
			...(shortening
				? {
						endsInMinutes:
							banMinutes(length.length, length.amount, length.unit) ??
							undefined,
					}
				: {}),
		});
	const problems = () => ({
		[customId]:
			shortening && length.length === "custom"
				? customLengthProblem(length.amount, length.unit)
				: null,
		[falseBanId]:
			asksWhy && falseBan === null ? "Choose why the ban is lifted." : null,
		[reasonId]:
			reason.trim().length < BAN_APPEAL_REASON_MIN
				? `Use at least ${BAN_APPEAL_REASON_MIN} characters.`
				: null,
	});
	return (
		<>
			<Button
				disabled={!power.ok}
				onClick={() => setOpen(true)}
				variant={outcome === "accepted" ? "default" : "secondary"}
			>
				{words.button}
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="sm:max-w-lg">
					<form
						className="grid min-w-0 gap-4"
						noValidate
						onSubmit={form.onSubmit(send, problems)}
					>
						<DialogHeader>
							<DialogTitle>{words.title}</DialogTitle>
							<DialogDescription>{power.text ?? words.says}</DialogDescription>
						</DialogHeader>
						{shortening ? (
							<EndsField
								appeal={appeal}
								form={form}
								id={id}
								onChange={setLength}
								value={length}
							/>
						) : null}
						{asksWhy ? (
							<div className="grid gap-2">
								<LiftReasonChoice
									id={id}
									onChange={(next) => {
										setFalseBan(next);
										form.clear(falseBanId);
									}}
									value={falseBan}
								/>
								{form.error(falseBanId)}
							</div>
						) : null}
						<Field>
							<FieldLabel htmlFor={reasonId}>Reason</FieldLabel>
							<Textarea
								id={reasonId}
								maxLength={BAN_APPEAL_REASON_MAX}
								onChange={(e) => {
									setReason(e.target.value);
									form.clear(reasonId);
								}}
								rows={3}
								value={reason}
								{...form.invalid(reasonId)}
							/>
							{form.error(reasonId) ?? (
								<FieldDescription>
									For the staff log. The player does not see it.
								</FieldDescription>
							)}
						</Field>
						<DialogFooter>
							<Button
								onClick={() => setOpen(false)}
								type="button"
								variant="outline"
							>
								Cancel
							</Button>
							<Button
								busy={decide.isPending}
								type="submit"
								variant={outcome === "denied" ? "destructive" : "default"}
							>
								{words.button}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</>
	);
}

/** Accept, shorten and deny on an open appeal, and why one is not offered. */
export function DecidePanel({
	appeal,
	root,
}: {
	appeal: AdminBanAppealDetail;
	root: boolean;
}) {
	const { accept, deny, shorten } = appeal.can;
	const blocked = [
		...new Set(
			[accept, shorten, deny].flatMap((p) => (!p.ok && p.text ? [p.text] : []))
		),
	];
	return (
		<Panel className="grid gap-4">
			<PanelTitle title="Decision" />
			<div className="flex flex-wrap gap-2">
				<DecideButton appeal={appeal} outcome="accepted" root={root} />
				<DecideButton appeal={appeal} outcome="shortened" root={root} />
				<DecideButton appeal={appeal} outcome="denied" root={root} />
			</div>
			{blocked.map((text) => (
				<p className="text-muted-foreground text-sm" key={text}>
					{text}
				</p>
			))}
		</Panel>
	);
}
