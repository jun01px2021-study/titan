"use client";

import { GROUP_CHAT_MAX_MEMBERS } from "@hype/contracts/group-chats-limits";
import { GUILD_RANK_LABELS } from "@hype/contracts/guilds-limits";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { UserMinusIcon, UserPlusIcon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { QueryError, SkeletonList } from "@/components/site/query-state";
import { countLabel } from "@/lib/format";

import { PersonRow } from "../../people-list";
import { useRemoveMember, useSilenceMember } from "./group-actions";
import {
	type ChatCard,
	type ChatMembersView,
	useGroupMembers,
} from "./group-queries";

type Member = ChatMembersView["items"][number];

/** What a member is, where it says something: nothing for a plain member. */
function rankText({ rank, silenced }: Member, guild: boolean): string {
	const label = rank === "owner" && !guild ? "Owner" : GUILD_RANK_LABELS[rank];
	const shown = rank === "member" ? [] : [label];
	return [...shown, ...(silenced ? ["Muted, cannot write"] : [])].join(" · ");
}

function MemberRow({ chat, member }: { chat: ChatCard; member: Member }) {
	const { canRemove, canSilence, player, silenced } = member;
	const { name, steamId } = player;
	const remove = useRemoveMember(chat);
	const silence = useSilenceMember(chat);
	const text = rankText(member, chat.kind === "guild");
	return (
		<PersonRow
			action={
				<>
					{canSilence ? (
						<Button
							aria-label={
								silenced ? `Let ${name} write` : `Stop ${name} from writing`
							}
							busy={silence.isPending}
							onClick={() => silence.mutate({ silenced: !silenced, steamId })}
							size="sm"
							variant="outline"
						>
							{silenced ? "Unmute" : "Mute"}
						</Button>
					) : null}
					{canRemove ? (
						<ConfirmButton
							busy={remove.isPending}
							confirmLabel="Remove"
							description="They lose this chat at once. To come back they need a new invite."
							destructive
							label={`Remove ${name}`}
							onConfirm={() => remove.mutate(steamId)}
							size="icon-sm"
							title={`Remove ${name} from the group?`}
							variant="ghost"
						>
							<UserMinusIcon />
						</ConfirmButton>
					) : null}
				</>
			}
			player={player}
		>
			{text ? (
				<p className="truncate text-muted-foreground text-xs">{text}</p>
			) : null}
		</PersonRow>
	);
}

/** A player who was asked and has not answered; the owner can take it back. */
function InvitedRow({
	canTakeBack,
	chat,
	player,
}: {
	canTakeBack: boolean;
	chat: ChatCard;
	player: Member["player"];
}) {
	const remove = useRemoveMember(chat);
	return (
		<PersonRow
			action={
				canTakeBack ? (
					<Button
						aria-label={`Take back the invite of ${player.name}`}
						busy={remove.isPending}
						onClick={() => remove.mutate(player.steamId)}
						size="sm"
						variant="outline"
					>
						Take back
					</Button>
				) : null
			}
			player={player}
		>
			<p className="text-muted-foreground text-xs">Has not answered yet</p>
		</PersonRow>
	);
}

/**
 * Who is in a chat. The owner of a group adds and removes players and takes
 * invites back; leaders of a guild stop members from writing. Mount it open.
 */
export function MembersDialog({
	chat,
	onAdd,
	onClose,
}: {
	chat: ChatCard;
	/** Opens "Add players"; null for everyone but the owner of a group. */
	onAdd: (() => void) | null;
	onClose: () => void;
}) {
	const members = useGroupMembers(chat);
	const { data } = members;
	const count = countLabel(data?.items.length ?? chat.memberCount, "player");
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent className="content-start sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="truncate pr-8">
						Players in {chat.name}
					</DialogTitle>
					<DialogDescription>
						{chat.kind === "guild"
							? `${count}, everyone in the guild.`
							: `${count}, up to ${GROUP_CHAT_MAX_MEMBERS}.`}
					</DialogDescription>
				</DialogHeader>
				{onAdd ? (
					<div>
						<Button
							className="pointer-coarse:h-11"
							onClick={onAdd}
							size="sm"
							variant="secondary"
						>
							<UserPlusIcon />
							Add players
						</Button>
					</div>
				) : null}
				{data ? (
					<ul className="space-y-1">
						{data.items.map((member) => (
							<MemberRow
								chat={chat}
								key={member.player.steamId}
								member={member}
							/>
						))}
					</ul>
				) : null}
				{data && data.invited.length > 0 ? (
					<section aria-labelledby="group-invited">
						<h3 className="font-semibold text-sm" id="group-invited">
							Invited
						</h3>
						<ul className="space-y-1">
							{data.invited.map((player) => (
								<InvitedRow
									canTakeBack={onAdd !== null}
									chat={chat}
									key={player.steamId}
									player={player}
								/>
							))}
						</ul>
					</section>
				) : null}
				{data || !members.error ? null : (
					<QueryError
						error={members.error}
						onRetry={() => members.refetch()}
						title="Couldn't load the players"
					/>
				)}
				{members.isPending ? (
					<div className="space-y-2">
						<SkeletonList className="h-10 rounded-lg" count={5} />
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
