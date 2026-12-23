"use client";

// The two threads of a ban appeal (/admin/ban-appeals/:number, #1629): the
// conversation the player reads, and the notes only staff read.
import {
	type AdminBanAppealDetail,
	BAN_APPEAL_NOTE_MAX,
} from "@hype/contracts/admin-ban-appeals";
import {
	BAN_APPEAL_TEXT_MAX,
	type BanAppealMessage,
} from "@hype/contracts/ban-appeal";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { Textarea } from "@hype/ui/components/textarea";
import { useId, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ViewerDate } from "@/components/core/viewer-date";
import { MarkdownEditor } from "@/components/social/markdown-editor";
import { PostBody } from "@/components/social/photo-stack/post-body";
import { useFormErrors } from "@/hooks/use-form-errors";
import { toast } from "@/lib/toast";

import { useAddAppealNote, useReplyToAppeal } from "./use-ban-appeals";

function Message({ message }: { message: BanAppealMessage }) {
	return (
		<li className="grid min-w-0 gap-2 rounded-xl bg-tint p-3">
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
				<p className="flex min-w-0 items-center gap-2 font-medium text-sm">
					<span className="truncate">{message.author}</span>
					{message.staff ? <Badge variant="secondary">Staff</Badge> : null}
				</p>
				<ViewerDate
					at={message.createdAt}
					className="text-muted-foreground text-xs"
					format="time"
				/>
			</div>
			<PostBody html={message.html} />
		</li>
	);
}

function ReplyForm({ number }: { number: number }) {
	const id = useId();
	const [message, setMessage] = useState("");
	const form = useFormErrors();
	const reply = useReplyToAppeal(number, () => {
		setMessage("");
		toast.success("Reply sent.");
	});
	return (
		<form
			className="grid min-w-0 gap-2"
			noValidate
			onSubmit={form.onSubmit(
				() => reply.mutate({ message: message.trim() }),
				() => ({ [id]: message.trim() ? null : "Write a reply first." })
			)}
		>
			<MarkdownEditor
				aria-label="Reply to the player"
				describedBy={form.invalid(id)["aria-describedby"]}
				id={id}
				invalid={form.invalid(id)["aria-invalid"]}
				maxLength={BAN_APPEAL_TEXT_MAX}
				onChange={(next) => {
					setMessage(next);
					form.clear(id);
				}}
				placeholder="Reply to the player"
				rows={4}
				value={message}
			/>
			{form.error(id)}
			<div className="flex justify-end">
				<Button busy={reply.isPending} type="submit">
					{reply.isPending ? "Sending…" : "Send reply"}
				</Button>
			</div>
		</form>
	);
}

/** The appeal and every reply, oldest first, with the reply box while open. */
export function ConversationPanel({
	appeal,
}: {
	appeal: AdminBanAppealDetail;
}) {
	const { reply } = appeal.can;
	return (
		<Panel className="grid gap-4">
			<PanelTitle hint="The player reads this." title="Conversation" />
			<ol className="grid gap-3">
				{appeal.messages.map((message) => (
					<Message key={message.id} message={message} />
				))}
			</ol>
			{reply.ok ? (
				<ReplyForm number={appeal.number} />
			) : (
				<p className="text-muted-foreground text-sm">{reply.text}</p>
			)}
		</Panel>
	);
}

/** Notes between staff; the player never sees them. */
export function NotesPanel({ appeal }: { appeal: AdminBanAppealDetail }) {
	const id = useId();
	const [text, setText] = useState("");
	const form = useFormErrors();
	const add = useAddAppealNote(appeal.number, () => {
		setText("");
		toast.success("Note added.");
	});
	return (
		<Panel className="grid gap-4">
			<PanelTitle hint="Only staff read these." title="Staff notes" />
			{appeal.notes.length > 0 ? (
				<ul className="grid gap-3 text-sm">
					{appeal.notes.map((note) => (
						<li className="min-w-0" key={note.id}>
							<p className="flex flex-wrap items-baseline gap-x-2">
								<span className="font-medium">{note.author}</span>
								<ViewerDate
									at={note.createdAt}
									className="text-muted-foreground text-xs"
									format="time"
								/>
							</p>
							<p className="whitespace-pre-wrap break-words">{note.text}</p>
						</li>
					))}
				</ul>
			) : null}
			<form
				className="grid gap-2"
				noValidate
				onSubmit={form.onSubmit(
					() => add.mutate({ text: text.trim() }),
					() => ({ [id]: text.trim() ? null : "Write a note first." })
				)}
			>
				<Textarea
					aria-label="New staff note"
					id={id}
					maxLength={BAN_APPEAL_NOTE_MAX}
					onChange={(e) => {
						setText(e.target.value);
						form.clear(id);
					}}
					placeholder="Add a note for staff"
					rows={3}
					value={text}
					{...form.invalid(id)}
				/>
				{form.error(id)}
				<div className="flex justify-end">
					<Button busy={add.isPending} type="submit" variant="secondary">
						{add.isPending ? "Adding…" : "Add note"}
					</Button>
				</div>
			</form>
		</Panel>
	);
}
