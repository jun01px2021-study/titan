"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { useMe } from "@/hooks/use-me";
import { TAP_AREA } from "@/lib/tap-area";

import { AuthorAvatar } from "./author";

/**
 * The Home composer's look for every comment and reply box (post comments,
 * forum replies, profile walls, Workshop and event comments): one filled
 * card with your avatar, the text straight on it, tools that fold open while
 * it has focus, and a brand pill to send. Nothing when signed out. Put a
 * `minimal` editor inside, with `CommentBoxActions` as its actions.
 */
export function CommentBox({
	children,
	compact,
	sheet,
	className,
	id,
	...drop
}: Pick<ComponentProps<"div">, "onDragOver" | "onDrop"> & {
	children: ReactNode;
	/** The smaller card of a comment list opened under a feed post. */
	compact?: boolean;
	/**
	 * The phone comments sheet: a chat composer with no avatar, one filled
	 * pill pinned above the keyboard. Pair it with `CommentSendArrow`.
	 */
	sheet?: boolean;
	className?: string;
	id?: string;
}) {
	const me = useMe();
	if (!me.data) {
		return null;
	}
	if (sheet) {
		return (
			<div
				className={cn(
					"flex min-h-11 items-end rounded-3xl bg-muted py-1 pr-1.5 pl-4",
					className
				)}
				data-comment-composer=""
				id={id}
				{...drop}
			>
				<div className="min-w-0 flex-1">{children}</div>
			</div>
		);
	}
	return (
		<div
			className={cn(
				"flex scroll-mt-24 gap-3 rounded-2xl bg-muted/60",
				compact ? "p-2.5" : "p-3",
				className
			)}
			data-comment-composer=""
			id={id}
			{...drop}
		>
			<AuthorAvatar
				author={{
					avatar: me.data.profile?.avatar || me.data.user.image || "",
					flair: me.data.flair,
					name: me.data.user.name,
					plus: false,
					steamId: me.data.user.steamId ?? undefined,
				}}
				size={compact ? "sm" : "default"}
			/>
			<div className="min-w-0 flex-1">{children}</div>
		</div>
	);
}

/**
 * The sheet composer's send: a 32px round arrow with a 44px hit area, dimmed
 * and inert until there is something to send.
 */
export function CommentSendArrow({
	canSend,
	pending,
	onSend,
	label = "Post comment",
}: {
	canSend: boolean;
	pending?: boolean;
	onSend: () => void;
	label?: string;
}) {
	const ready = canSend && !pending;
	return (
		<button
			aria-disabled={!ready || undefined}
			aria-label={label}
			className={cn(
				"relative mb-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 ease-out after:absolute after:-inset-1.5 motion-reduce:transition-none",
				ready ? "active:scale-90" : "pointer-events-none opacity-40"
			)}
			onClick={ready ? onSend : undefined}
			// Keep the keyboard up: a tap must not blur the editor first.
			onMouseDown={(e) => e.preventDefault()}
			type="button"
		>
			<ArrowUpIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
		</button>
	);
}

/** Cancel (only with a draft) and the brand pill that sends. */
export function CommentBoxActions({
	hasDraft,
	canSend,
	pending,
	onCancel,
	onSend,
	label = "Comment",
	submit,
}: {
	hasDraft: boolean;
	/** False keeps the pill dimmed, as an empty draft does. */
	canSend: boolean;
	pending?: boolean;
	onCancel: () => void;
	/** Not needed when `submit` makes the pill its form's submit button. */
	onSend?: () => void;
	label?: string;
	submit?: boolean;
}) {
	return (
		<>
			{hasDraft ? (
				<Button
					className={cn("rounded-full", TAP_AREA)}
					onClick={onCancel}
					size="sm"
					type="button"
					variant="ghost"
				>
					Cancel
				</Button>
			) : null}
			<Button
				busy={pending}
				className={cn(
					"rounded-full bg-brand px-4 font-bold text-brand-foreground hover:bg-brand/90",
					TAP_AREA
				)}
				disabled={!canSend}
				onClick={submit ? undefined : onSend}
				size="sm"
				type={submit ? "submit" : "button"}
			>
				{label}
			</Button>
		</>
	);
}
