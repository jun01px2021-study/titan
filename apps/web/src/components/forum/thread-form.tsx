"use client";

import type { ThreadDraftPart } from "@hype/contracts/social-limits";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon, ListChecksIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { liveDrafts } from "@/components/social/live-drafts";
import { useBoxDraft, useDraftWords } from "@/components/social/use-box-draft";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { errorMessage } from "@/lib/error-message";
import type { DraftSession } from "@/lib/post-draft-session";
import { toast } from "@/lib/toast";
import { hexColor } from "./author-chip";
import { MarkdownEditor } from "./markdown-editor";
import { threadHref } from "./thread-card";
import { ThreadDrafts } from "./thread-drafts";
import {
	type Category,
	type CreateThreadResponse,
	type DailyReward,
	POLL_DURATION_OPTIONS,
	rewardMessage,
} from "./types";
import { useForumViewer } from "./use-forum-viewer";

const POLL_LENGTHS = POLL_DURATION_OPTIONS.map((option) => ({
	label: option.label,
	value: String(option.value),
}));

const MAX_TAGS = 3;
const POLL_OPTION_SLOTS = 10;

/** The box of the New Thread page (#240). */
const NEW_THREAD_BOX = "forum:new";

const EMPTY_THREAD: ThreadDraftPart = {
	locked: false,
	pinned: false,
	poll: null,
	tagIds: [],
	title: "",
};

type Poll = NonNullable<ThreadDraftPart["poll"]>;

/** All the option fields, the filled ones first. */
const pollFields = (poll: Poll | null): Poll => ({
	length: poll?.length ?? 0,
	options: Array.from(
		{ length: POLL_OPTION_SLOTS },
		(_slot, index) => poll?.options[index] ?? ""
	),
	question: poll?.question ?? "",
});

/** What the poll is sent with (null: no poll). */
function wantedPoll(poll: Poll | null): Poll | null {
	const question = poll?.question.trim();
	return poll && question
		? {
				length: poll.length,
				options: poll.options.map((o) => o.trim()).filter(Boolean),
				question,
			}
		: null;
}

export interface ThreadFormInitial {
	id: string;
	locked: boolean;
	message: string;
	pinned: boolean;
	tagIds: string[];
	title: string;
}

function TagSelect({
	categories,
	value,
	onChange,
}: {
	categories: Category[];
	value: string[];
	onChange: (ids: string[]) => void;
}) {
	const toggle = (id: string) => {
		if (value.includes(id)) {
			onChange(value.filter((v) => v !== id));
		} else if (value.length < MAX_TAGS) {
			onChange([...value, id]);
		} else {
			toast.error(`You can select up to ${MAX_TAGS} tags.`);
		}
	};
	return (
		<div className="flex flex-wrap gap-1.5">
			{categories.map((c) => {
				const active = value.includes(c.id);
				return (
					<button
						aria-pressed={active}
						className={cn(
							"inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
							active
								? "border-foreground bg-foreground text-background"
								: "text-muted-foreground hover:bg-tint-strong hover:text-foreground"
						)}
						key={c.id}
						onClick={() => toggle(c.id)}
						type="button"
					>
						<span
							aria-hidden
							className="size-1.5 rounded-full bg-current"
							style={
								active ? undefined : { backgroundColor: hexColor(c.color) }
							}
						/>
						{c.name}
					</button>
				);
			})}
			{categories.length === 0 ? (
				<p className="text-muted-foreground text-xs">No tags yet.</p>
			) : null}
		</div>
	);
}

function PollFields({
	onChange,
	poll,
}: {
	onChange: (poll: Poll) => void;
	poll: Poll;
}) {
	const { length, options, question } = poll;
	return (
		<div className="space-y-3 p-3 pt-0">
			<p className="text-muted-foreground text-xs">
				Optional. A poll needs at least 2 options.
			</p>
			<div className="grid gap-3 sm:grid-cols-[1fr_180px]">
				<Input
					aria-label="Poll question"
					maxLength={300}
					onChange={(e) => onChange({ ...poll, question: e.target.value })}
					placeholder="Poll Question"
					value={question}
				/>
				<OptionSelect
					aria-label="Poll duration"
					className="w-auto"
					onValueChange={(next) => onChange({ ...poll, length: Number(next) })}
					options={POLL_LENGTHS}
					value={String(length)}
				/>
			</div>
			<div className="grid gap-2 sm:grid-cols-2">
				{options.map((value, i) => (
					<Input
						aria-label={`Poll option ${i + 1}`}
						key={`opt-${i.toString()}`}
						maxLength={200}
						onChange={(e) =>
							onChange({
								...poll,
								options: options.map((o, j) => (j === i ? e.target.value : o)),
							})
						}
						placeholder={`Option ${i + 1}`}
						value={value}
					/>
				))}
			</div>
		</div>
	);
}

interface ThreadFormProps {
	categories: Category[];
	initial?: ThreadFormInitial;
}

/** New Thread / Edit Thread form (legacy forum.php?new and ?edit). */
export function ThreadForm({ categories, initial }: ThreadFormProps) {
	return initial ? (
		<EditedThread categories={categories} initial={initial} />
	) : (
		<NewThread categories={categories} />
	);
}

function EditedThread({ categories, initial }: Required<ThreadFormProps>) {
	const [message, setMessage] = useState(initial.message);
	const [thread, setThread] = useState<ThreadDraftPart>({
		locked: initial.locked,
		pinned: initial.pinned,
		poll: null,
		tagIds: initial.tagIds,
		title: initial.title,
	});
	return (
		<ThreadFields
			categories={categories}
			initial={initial}
			message={message}
			onMessage={setMessage}
			onThread={(part) => setThread((now) => ({ ...now, ...part }))}
			thread={thread}
		/>
	);
}

/**
 * A new thread keeps itself while it is written (#240): text, title, tags
 * and poll are back after a reload. "Drafts" has the ones put away.
 */
function NewThread({ categories }: ThreadFormProps) {
	const { key, session } = useBoxDraft(NEW_THREAD_BOX, "thread");
	const { text, thread } = useDraftWords(session);
	const now = thread ?? EMPTY_THREAD;
	return (
		<ThreadFields
			categories={categories}
			drafts={(locked) =>
				session ? (
					<ThreadDrafts
						box={NEW_THREAD_BOX}
						locked={locked}
						session={session}
					/>
				) : null
			}
			key={key}
			message={text}
			onMessage={(next) => session?.edit({ text: next })}
			onThread={(part) =>
				session?.edit({
					thread: { ...(session.words().thread ?? EMPTY_THREAD), ...part },
				})
			}
			session={session}
			thread={{
				...now,
				// A tag may be gone since.
				tagIds: now.tagIds.filter((id) => categories.some((c) => c.id === id)),
			}}
		/>
	);
}

function ThreadFields({
	categories,
	drafts,
	initial,
	message,
	onMessage,
	onThread,
	session = null,
	thread,
}: ThreadFormProps & {
	/** The draft buttons; `locked` while the thread is on its way. */
	drafts?: (locked: boolean) => ReactNode;
	message: string;
	onMessage: (message: string) => void;
	onThread: (part: Partial<ThreadDraftPart>) => void;
	session?: DraftSession | null;
	thread: ThreadDraftPart;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const { isAdmin } = useForumViewer();
	const editing = Boolean(initial);

	const { locked, pinned, tagIds, title } = thread;
	const pollOpen = thread.poll !== null;
	// Closing the poll leaves it out, and opening it again brings it back.
	const [poll, setPoll] = useState(() => pollFields(thread.poll));

	const attempt = useAttemptKey();
	const mutation = useMutation({
		mutationFn: () => {
			const wanted = wantedPoll(thread.poll);
			if (wanted && wanted.options.length < 2) {
				return Promise.reject(new Error("A poll needs at least 2 options."));
			}
			const body = {
				message,
				tagIds,
				title,
				...(isAdmin ? { locked, pinned } : {}),
			};
			if (initial) {
				return api.patch<{ id: string }>(
					`/api/forum/threads/${initial.id}`,
					body,
					{ idempotencyKey: attempt.keyFor({ body, id: initial.id }) }
				);
			}
			const createBody = { ...body, poll: wanted };
			return api.post<CreateThreadResponse>("/api/forum/threads", createBody, {
				idempotencyKey: attempt.keyFor(createBody),
			});
		},
		onError: (error) => {
			if (session) {
				session.sending(false);
				liveDrafts.putBack(session);
			}
			toast.error(errorMessage(error));
		},
		onMutate: () => session?.sending(true),
		onSuccess: (result) => {
			attempt.reset();
			// The form stays as it is until the new thread's page is there.
			session?.posted().catch(() => undefined);
			queryClient.invalidateQueries({ queryKey: ["forum"] });
			const reward =
				"reward" in result ? rewardMessage(result.reward as DailyReward) : null;
			if (reward) {
				toast.success(reward);
				invalidateMe();
			} else {
				toast.success(editing ? "Thread updated." : "Thread created.");
			}
			router.push(threadHref(result.id));
			router.refresh();
		},
	});

	const form = useFormErrors();
	const submitLabel = editing ? "Save changes" : "Create Thread";
	const buttonLabel = mutation.isPending ? "Saving…" : submitLabel;

	return (
		<form
			className="space-y-5"
			noValidate
			onSubmit={form.onSubmit(
				() => mutation.mutate(),
				() => ({
					"thread-content": message.trim() ? null : "Write the thread content.",
					"thread-title": title.trim() ? null : "Enter a title.",
				})
			)}
		>
			<div className="space-y-1.5">
				<Label htmlFor="thread-title">Title</Label>
				<Input
					className="h-10 text-base"
					id="thread-title"
					maxLength={200}
					onChange={(e) => {
						onThread({ title: e.target.value });
						form.clear("thread-title");
					}}
					placeholder="Title"
					value={title}
					{...form.invalid("thread-title")}
				/>
				{form.error("thread-title")}
			</div>
			<div className="space-y-1.5">
				<Label htmlFor="thread-content">Content</Label>
				<MarkdownEditor
					describedBy={form.invalid("thread-content")["aria-describedby"]}
					id="thread-content"
					invalid={form.invalid("thread-content")["aria-invalid"]}
					minRows={12}
					onChange={(value) => {
						onMessage(value);
						form.clear("thread-content");
					}}
					placeholder="Write your thread… Markdown supported."
					value={message}
				/>
				{form.error("thread-content")}
			</div>
			<div className="space-y-1.5">
				<p className="flex items-center gap-2 font-medium text-sm leading-none">
					Tags{" "}
					<span className="font-normal text-muted-foreground">
						({tagIds.length}/{MAX_TAGS})
					</span>
				</p>
				<TagSelect
					categories={categories}
					onChange={(ids) => onThread({ tagIds: ids })}
					value={tagIds}
				/>
			</div>
			{isAdmin ? (
				<div className="flex flex-wrap gap-5">
					<Label className="flex items-center gap-2 font-normal">
						<Checkbox
							checked={locked}
							onCheckedChange={(v) => onThread({ locked: Boolean(v) })}
						/>
						Lock thread
					</Label>
					<Label className="flex items-center gap-2 font-normal">
						<Checkbox
							checked={pinned}
							onCheckedChange={(v) => onThread({ pinned: Boolean(v) })}
						/>
						Pin thread
					</Label>
				</div>
			) : null}
			{editing ? null : (
				<Collapsible
					className="rounded-lg bg-tint"
					onOpenChange={(open) => onThread({ poll: open ? poll : null })}
					open={pollOpen}
				>
					<CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2.5 text-left font-medium text-sm">
						<ListChecksIcon className="size-4" />
						Poll
						<span className="font-normal text-muted-foreground text-xs">
							(optional)
						</span>
						<ChevronDownIcon
							className={cn(
								"ml-auto size-4 transition-transform",
								pollOpen && "rotate-180"
							)}
						/>
					</CollapsibleTrigger>
					<CollapsibleContent>
						<PollFields
							onChange={(next) => {
								setPoll(next);
								onThread({ poll: next });
							}}
							poll={poll}
						/>
					</CollapsibleContent>
				</Collapsible>
			)}
			<div className="flex flex-wrap items-center justify-end gap-2">
				{drafts?.(mutation.isPending)}
				<Button onClick={() => router.back()} type="button" variant="ghost">
					Cancel
				</Button>
				<Button busy={mutation.isPending} type="submit">
					{buttonLabel}
				</Button>
			</div>
		</form>
	);
}
