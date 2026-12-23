"use client";

// Add a ban appeal on a player's behalf, or edit one (/admin/ban-appeals,
// #1629). A dialog on a computer, a drawer from the bottom on a phone (the
// Dialog default).
import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";
import {
	BAN_APPEAL_STATUS_TEXT,
	BAN_APPEAL_TEXT_MAX,
	BAN_APPEAL_TEXT_MIN,
	OPEN_BAN_APPEAL_STATUSES,
} from "@hype/contracts/ban-appeal";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useState } from "react";

import { FilterChips } from "@/components/admin/kit/controls";
import { type FormErrors, useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";

import { useCreateBanAppeal, useUpdateBanAppeal } from "./use-ban-appeals";

type OpenStatus = (typeof OPEN_BAN_APPEAL_STATUSES)[number];

const OPEN_OPTIONS = OPEN_BAN_APPEAL_STATUSES.map((value) => ({
	label: BAN_APPEAL_STATUS_TEXT[value],
	value,
}));

function EditorDialog({
	open,
	onOpenChange,
	title,
	description,
	busy,
	submitLabel,
	onSubmit,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	busy: boolean;
	submitLabel: string;
	onSubmit: ReturnType<FormErrors["onSubmit"]>;
	children: ReactNode;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form className="grid min-w-0 gap-4" noValidate onSubmit={onSubmit}>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogHeader>
					{children}
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={busy} type="submit">
							{submitLabel}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** The appeal's text; `form` checks its length on submit. */
function MessageField({
	form,
	id,
	onChange,
	value,
}: {
	form: FormErrors;
	id: string;
	onChange: (value: string) => void;
	value: string;
}) {
	return (
		<Field>
			<FieldLabel htmlFor={id}>Appeal</FieldLabel>
			<Textarea
				id={id}
				maxLength={BAN_APPEAL_TEXT_MAX}
				onChange={(e) => {
					onChange(e.target.value);
					form.clear(id);
				}}
				placeholder="What the player wrote"
				rows={6}
				value={value}
				{...form.invalid(id)}
			/>
			{form.error(id)}
		</Field>
	);
}

const messageProblem = (message: string) =>
	message.trim().length < BAN_APPEAL_TEXT_MIN
		? `Use at least ${BAN_APPEAL_TEXT_MIN} characters.`
		: null;

/** "Add appeal": for one a player sent somewhere else; opens it after. */
export function AddBanAppealButton() {
	const id = useId();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [steamId, setSteamId] = useState("");
	const [message, setMessage] = useState("");
	const form = useFormErrors();
	const steam = `${id}-steam`;
	const text = `${id}-message`;
	const create = useCreateBanAppeal((created) => {
		setOpen(false);
		setSteamId("");
		setMessage("");
		toast.success("Appeal added.");
		router.push(`/admin/ban-appeals/${created.number}` as Route);
	});
	return (
		<>
			<Button onClick={() => setOpen(true)}>Add appeal</Button>
			<EditorDialog
				busy={create.isPending}
				description="For a banned player who wrote to staff outside the website. The player sees it on their ban page."
				onOpenChange={setOpen}
				onSubmit={form.onSubmit(
					() =>
						create.mutate({
							message: message.trim(),
							steamId: steamId.trim(),
						}),
					() => ({
						[steam]: steamId.trim() ? null : "Enter the player's SteamID.",
						[text]: messageProblem(message),
					})
				)}
				open={open}
				submitLabel={create.isPending ? "Adding…" : "Add appeal"}
				title="Add a ban appeal"
			>
				<Field>
					<FieldLabel htmlFor={steam}>Player's SteamID</FieldLabel>
					<Input
						autoComplete="off"
						id={steam}
						maxLength={64}
						onChange={(e) => {
							setSteamId(e.target.value);
							form.clear(steam);
						}}
						placeholder="76561198… or [U:1:…]"
						value={steamId}
						{...form.invalid(steam)}
					/>
					{form.error(steam)}
				</Field>
				<MessageField
					form={form}
					id={text}
					onChange={setMessage}
					value={message}
				/>
			</EditorDialog>
		</>
	);
}

/**
 * "Edit" on an open appeal: new or reviewing, and the text of one staff added
 * (a player's own words stay as they wrote them).
 */
export function EditBanAppealButton({
	appeal,
}: {
	appeal: AdminBanAppealDetail;
}) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const [status, setStatus] = useState<OpenStatus>("new");
	const [message, setMessage] = useState("");
	const form = useFormErrors();
	const text = `${id}-message`;
	const byStaff = appeal.addedBy !== null;
	const update = useUpdateBanAppeal(appeal.number, () => {
		setOpen(false);
		toast.success("Appeal saved.");
	});
	return (
		<>
			<Button
				onClick={() => {
					setStatus(appeal.status === "new" ? "new" : "reviewing");
					setMessage(appeal.message);
					form.clear(text);
					setOpen(true);
				}}
				variant="secondary"
			>
				Edit
			</Button>
			<EditorDialog
				busy={update.isPending}
				description="Changes are logged in the staff log."
				onOpenChange={setOpen}
				onSubmit={form.onSubmit(
					() =>
						update.mutate({
							status,
							...(byStaff ? { message: message.trim() } : {}),
						}),
					() => ({ [text]: byStaff ? messageProblem(message) : null })
				)}
				open={open}
				submitLabel={update.isPending ? "Saving…" : "Save"}
				title={`Edit appeal #${appeal.number}`}
			>
				<Field className="min-w-0">
					<p className="font-medium text-sm">Status</p>
					<FilterChips
						label="Status"
						onChange={setStatus}
						options={OPEN_OPTIONS}
						value={status}
					/>
				</Field>
				{byStaff ? (
					<MessageField
						form={form}
						id={text}
						onChange={setMessage}
						value={message}
					/>
				) : null}
			</EditorDialog>
		</>
	);
}
