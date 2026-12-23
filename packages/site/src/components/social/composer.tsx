"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import { COMPOSER_ID } from "@/components/site/anchors";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { usePictureAttachments } from "@/hooks/use-picture-attachments";
import { useStoredValue } from "@/hooks/use-stored-value";
import { api, outcomeUncertain } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { withPictures } from "@/lib/picture-attachments";
import { toast } from "@/lib/toast";
import { AuthorAvatar } from "./author";
import { errorToast, rewardToast } from "./feedback";
import { useViewerGuild } from "./guild-feed";
import { useDraftLinkCard } from "./link-card";
import { MarkdownEditor } from "./markdown-editor";
import type { PostOptionsButton as PostOptionsButtonType } from "./post-options";
import {
	type AudienceChoice,
	DEFAULT_REPLY_SETTINGS,
	type ReplySettings,
} from "./post-options-model";
import { rulesAgreementDue, rulesAgreementKey } from "./posting-rules-key";
import { SignInPrompt } from "./sign-in-prompt";
import type { DailyReward, FeedPost } from "./types";

export const POST_MAX_LENGTH = 5000;

/** Who reads a new post: everyone, or the writer's guild (#741). */
export type PostAudience = "guild" | "guild-public" | "public";

/* Shown about once a week, so the rules dialog is a chunk of its own. */
const PostingRulesDialog = dynamic(
	() => import("./posting-rules").then((m) => m.PostingRulesDialog),
	{ ssr: false }
);

/*
 * Post options (#788) show once the composer has the focus. The panel's
 * popover, drawer and switches load then, not with every page that has a
 * composer or reads POST_MAX_LENGTH from this file.
 */
const PostOptionsButton = dynamic(
	() => import("./post-options").then((m) => m.PostOptionsButton),
	{ ssr: false }
) as typeof PostOptionsButtonType;

/* Shown once a picture is picked. */
const PictureStrip = dynamic(
	() => import("./picture-strip").then((m) => m.PictureStrip),
	{ ssr: false }
);

/** The page's own composer is where "Post" links lead; a dialog's is not. */
const anchorOf = (initialText: string, inDialog: boolean) =>
	initialText || inDialog ? undefined : COMPOSER_ID;

/**
 * Activity post composer. About once a week it shows the posting rules before
 * a post goes out: one "Agree and post" button, remembered in this browser.
 * A member of a guild may post to it instead (the guild page's endpoint).
 * Pictures upload while the player writes and go out below the text; one
 * alone is a post too. `initialText` is what a "Share to feed" starts with
 * (#1429); nothing goes out before the player presses Post. The plus button's
 * dialog (#1552) follows the draft with `onText`.
 */
export function Composer({
	autoFocus,
	className,
	inDialog = false,
	initialText = "",
	onCancel,
	onPosted,
	onText,
}: {
	autoFocus?: boolean;
	className?: string;
	/** Opened over a page, which may have its own composer. */
	inDialog?: boolean;
	initialText?: string;
	/** The player dropped the draft. */
	onCancel?: () => void;
	onPosted: (post: FeedPost) => void;
	/** Each change of the draft's text. */
	onText?: (text: string) => void;
}) {
	const me = useMe();
	const invalidateMe = useInvalidateMe();
	const [text, setText] = useState(initialText);
	const pictures = usePictureAttachments();
	const content = withPictures(text, pictures.urls);
	// The card of the draft's first link (#237), which the author may remove.
	const linkCard = useDraftLinkCard(text);
	const [editorKey, setEditorKey] = useState(0);
	const [rulesOpen, setRulesOpen] = useState(false);
	const [rulesMounted, setRulesMounted] = useState(false);
	const [agreedAt, setAgreedAt] = useStoredValue(
		rulesAgreementKey(me.data?.user.id ?? "guest")
	);

	const queryClient = useQueryClient();
	const guild = useViewerGuild();
	const [picked, setAudience] = useState<PostAudience>("public");
	// Left the guild meanwhile: back to everyone.
	const audience = guild ? picked : "public";
	const guildPath = guild
		? `/api/guilds/${encodeURIComponent(guild.tag)}/posts`
		: null;
	// Who can reply and quote, and approval (#788): sent only when changed.
	const [settings, setSettings] = useState<ReplySettings>(
		DEFAULT_REPLY_SETTINGS
	);
	const [optionsOpen, setOptionsOpen] = useState(false);
	const replyOptions = {
		...(settings.approveReplies ? { approveReplies: true } : {}),
		...(settings.replyAudience === "anyone"
			? {}
			: { replyAudience: settings.replyAudience }),
	};
	const body =
		audience === "public"
			? { content, ...replyOptions, ...linkCard.choice }
			: {
					content,
					guildOnly: audience === "guild",
					...replyOptions,
					...linkCard.choice,
				};
	const audienceChoice: AudienceChoice<PostAudience> | null = guild
		? {
				onChange: setAudience,
				options: [
					{ label: "Everyone", value: "public" },
					{ label: `${guild.name} members`, value: "guild" },
					{ label: `${guild.name} page, public`, value: "guild-public" },
				],
				value: audience,
			}
		: null;

	const attempt = useAttemptKey();
	const create = useMutation({
		mutationFn: () =>
			api.post<{ post: FeedPost; reward: DailyReward | null }>(
				guildPath && audience !== "public" ? guildPath : "/api/social/posts",
				body,
				{
					idempotencyKey: attempt.keyFor({
						audience,
						content,
						...replyOptions,
						...linkCard.choice,
					}),
				}
			),
		onError: (error, _input, sent) => {
			pictures.store.failed(sent ?? [], outcomeUncertain(error));
			errorToast(error, "An error occurred while adding your new post.");
		},
		onMutate: () => pictures.store.send(),
		onSuccess: ({ post, reward }, _input, sent) => {
			attempt.reset();
			pictures.store.posted(sent);
			setText("");
			setEditorKey((k) => k + 1);
			setSettings(DEFAULT_REPLY_SETTINGS);
			linkCard.reset();
			onPosted(post);
			toast.success("Posted");
			if (guild && audience !== "public") {
				queryClient.invalidateQueries({
					queryKey: ["guilds", guild.tag, "posts"],
				});
			}
			rewardToast(reward);
			if (reward) {
				invalidateMe();
			}
		},
	});

	if (me.isPending) {
		return null;
	}
	if (!me.data) {
		return (
			<div className="px-4 py-3">
				<SignInPrompt action="post" />
			</div>
		);
	}

	const submit = () => {
		if (rulesAgreementDue(agreedAt, Date.now())) {
			setRulesMounted(true);
			setRulesOpen(true);
		} else {
			create.mutate();
		}
	};

	return (
		<div
			// One seamless card: the text sits straight on the card colour with no
			// box of its own, and the toolbar fades in only while it has focus.
			className={cn(
				"mx-4 mt-1 mb-3 flex scroll-mt-28 gap-3 rounded-2xl bg-muted/60 p-3 md:scroll-mt-20",
				className
			)}
			data-quiet-flat=""
			id={anchorOf(initialText, inDialog)}
			{...pictures.dropZone}
		>
			<AuthorAvatar
				author={{
					avatar: me.data.profile?.avatar || me.data.user.image || "",
					name: me.data.user.name,
					plus: false,
				}}
				size="lg"
			/>
			<div className="min-w-0 flex-1">
				<MarkdownEditor
					actions={
						<>
							<PostOptionsButton
								audience={audienceChoice}
								onChange={setSettings}
								onOpenChange={setOptionsOpen}
								value={settings}
							/>
							{(text || pictures.has) && !create.isPending ? (
								<Button
									onClick={() => {
										pictures.store.clear();
										setText("");
										linkCard.reset();
										setEditorKey((k) => k + 1);
										onCancel?.();
									}}
									size="sm"
									variant="ghost"
								>
									Cancel
								</Button>
							) : null}
							{/* White words on a deeper cut of the accent (Jia Wei, 28 Nov 2026):
							    40% darker keeps white at AA (about 6:1 on Titan blue). */}
							<Button
								className="rounded-full bg-[color-mix(in_oklch,var(--brand),black_40%)] px-5 font-bold text-white hover:bg-[color-mix(in_oklch,var(--brand),black_48%)]"
								disabled={!(content && pictures.ready) || create.isPending}
								onClick={submit}
							>
								Post
							</Button>
						</>
					}
					autoFocus={autoFocus}
					items
					keepOpen={optionsOpen}
					key={editorKey}
					maxLength={POST_MAX_LENGTH - pictures.length}
					minimal
					onChange={(next) => {
						setText(next);
						onText?.(next);
					}}
					onPictures={pictures.add}
					pictures={
						pictures.has || linkCard.preview ? (
							<>
								{pictures.has ? (
									<PictureStrip
										className="pt-1"
										locked={create.isPending}
										pictures={pictures}
									/>
								) : null}
								{linkCard.preview}
							</>
						) : null
					}
					placeholder="What's happening? Type @ to mention a player"
					rows={1}
					value={text}
				/>
			</div>
			{rulesMounted ? (
				<PostingRulesDialog
					onAccept={() => {
						setAgreedAt(String(Date.now()));
						create.mutate();
					}}
					onOpenChange={setRulesOpen}
					open={rulesOpen}
					pending={create.isPending}
				/>
			) : null}
		</div>
	);
}
