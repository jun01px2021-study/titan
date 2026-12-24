"use client";

// The avatar picker (#434, #1335; opened from the profile, the settings and
// the Loadout, ./avatar-change.tsx): two big tiles, the Steam picture
// and the titan 3D avatar (the player's own head and shoulders as worn in
// game). What is behind it is not chosen here: it is the backdrop item the
// player wears, or the team wall (#1833). A dialog on a computer, a sheet of
// half the screen on a phone. The saved picture becomes the profile's avatar
// everywhere.

import type {
	AvatarChoice,
	AvatarChoiceBody,
	AvatarClass,
} from "@hype/contracts/avatar-choice";
import {
	type FlairLoadout,
	findFlairItem,
	shownFlair,
} from "@hype/contracts/flair-catalog";
import { wornId } from "@hype/contracts/flair-worn";
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { PlayerAvatar } from "@/components/flair/player-avatar";
import { PlayerPicture } from "@/components/player/player-picture";
import { ClassIcon } from "@/components/servers/player-faces";
import { classTitle } from "@/components/tf2/classes";
import { useInvalidateMe } from "@/hooks/use-me";
import { api, errorMessage } from "@/lib/api-client";
import {
	removeUpload,
	uploadErrorText,
	uploadPicture,
} from "@/lib/media-upload";
import { toast } from "@/lib/toast";
import { AvatarTile, ClassChoices } from "./avatar-options";
import { avatarSquare } from "./avatar-still";
import { useMyFlair } from "./use-my-flair";
import { type TitanAvatar, useTitanAvatar } from "./use-titan-avatar";

export const AVATAR_CHOICE_KEY = ["avatar-choice"] as const;

type Side = "steam" | "titan";

/** Uploads the see-through bust, then names it as the avatar. */
async function saveTitan({ team, tfClass }: TitanAvatar, bust: string) {
	const blob = await avatarSquare(bust);
	if (!blob) {
		throw new Error("The picture could not be drawn on this device.");
	}
	const type = blob.type || "image/webp";
	const file = new File([blob], `avatar.${type.split("/")[1] ?? "webp"}`, {
		type,
	});
	const upload = await uploadPicture(file);
	try {
		return await api.put<AvatarChoice>("/api/core/avatar", {
			kind: "loadout",
			team,
			tfClass,
			upload: upload.id,
		} satisfies AvatarChoiceBody);
	} catch (error) {
		removeUpload(upload.id).catch(() => undefined);
		throw error;
	}
}

/** The titan 3D picture with the flair the player wears, as others see it. */
function TitanPicture({
	flair,
	look,
	steamId,
}: {
	flair: FlairLoadout | undefined;
	look: TitanAvatar;
	steamId: string;
}) {
	return (
		<PlayerAvatar
			context="profile"
			flair={flair}
			look={{ cut: look.bust ?? "", team: look.team }}
			steamId={steamId}
		>
			<span
				aria-hidden="true"
				className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-full md:size-36"
			>
				{look.bust ? (
					// biome-ignore lint/performance/noImgElement: drawn in this browser.
					<img
						alt=""
						className="size-full"
						height={160}
						src={look.bust}
						width={160}
					/>
				) : (
					<ClassIcon
						className={
							look.failed
								? "size-3/4 text-white/80"
								: "size-3/4 animate-pulse text-white/40"
						}
						tfClass={look.tfClass}
					/>
				)}
			</span>
		</PlayerAvatar>
	);
}

/** What is behind the titan 3D avatar, in words. */
function backdropWorn(flair: FlairLoadout): string {
	const own = shownFlair(flair).backdrop;
	const name = own ? findFlairItem(own)?.name : undefined;
	return name ?? (wornId(flair, "backdrop") ? "from your theme" : "team wall");
}

/** Names the backdrop and leads to where it is changed. */
function BackdropNote({ flair }: { flair: FlairLoadout }) {
	return (
		<p className="text-muted-foreground text-sm">
			Backdrop:{" "}
			<span className="font-medium text-foreground">{backdropWorn(flair)}</span>
			.{" "}
			<Link
				className="font-medium text-foreground underline underline-offset-4"
				href="/loadout/site#look"
			>
				Change it in your Loadout
			</Link>
		</p>
	);
}

/** What the titan 3D tile says about its picture. */
function titanNote({ bust, failed, tfClass, worn }: TitanAvatar): string {
	if (failed) {
		return "Your look could not be drawn on this device. Try on a computer.";
	}
	if (!bust) {
		return "Drawing your look.";
	}
	return worn
		? `Your ${classTitle(tfClass)}, as you last wore it in game.`
		: `The ${classTitle(tfClass)}. Play one on a Titan server and your look shows here.`;
}

export function AvatarPicker({
	name,
	onOpenChange,
	open,
	steamId,
}: {
	name: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	steamId: string;
}) {
	const phone = useIsMobile();
	const router = useRouter();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const current = useQuery({
		queryFn: () => api.get<AvatarChoice>("/api/core/avatar"),
		queryKey: AVATAR_CHOICE_KEY,
	});
	const saved = current.data;
	const flair = useMyFlair().mine.data?.equipped;
	const [side, setSide] = useState<Side | null>(null);
	const [tfClass, setClass] = useState<AvatarClass | null>(null);

	const savedSide: Side =
		(saved?.kind ?? "steam") === "steam" ? "steam" : "titan";
	const tried = side ?? savedSide;
	const titan = useTitanAvatar({
		open: open && saved !== undefined,
		steamId,
		wanted: tfClass ?? saved?.tfClass ?? null,
	});

	// Pages drawn on the server show the new picture too. Only once the picker
	// has left the address: Next drops a refresh that a step back overtakes.
	const stale = useRef<boolean>(false);
	useEffect(() => {
		if (!open && stale.current) {
			stale.current = false;
			router.refresh();
		}
	}, [open, router]);

	function close(next: boolean) {
		if (!next) {
			setSide(null);
			setClass(null);
		}
		onOpenChange(next);
	}

	const save = useMutation({
		mutationFn: (): Promise<AvatarChoice> =>
			tried === "titan" && titan.bust
				? saveTitan(titan, titan.bust)
				: api.put<AvatarChoice>("/api/core/avatar", {
						kind: "steam",
					} satisfies AvatarChoiceBody),
		onError: (error) => {
			toast.error(
				tried === "titan"
					? uploadErrorText(error)
					: errorMessage(error, "Your avatar could not be saved.")
			);
		},
		onSuccess: (choice) => {
			queryClient.setQueryData(AVATAR_CHOICE_KEY, choice);
			invalidateMe();
			// Posts, chat, comments and boards on this page show it at once.
			queryClient.invalidateQueries({
				predicate: ({ queryKey }) => queryKey[0] !== AVATAR_CHOICE_KEY[0],
			});
			stale.current = true;
			toast.success("Avatar saved. It shows everywhere on titan.tf now.");
			close(false);
		},
	});

	// A titan 3D picture is drawn from the latest look: always savable.
	const wearing = saved?.kind === "steam" && tried === "steam";
	const ready =
		saved !== undefined && (tried === "steam" || titan.bust !== null);

	const choices = (
		<>
			<fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
				<legend className="sr-only">Avatar</legend>
				<AvatarTile
					name="Steam"
					note="Your Steam profile picture, updated each time you sign in."
					onPick={() => setSide("steam")}
					picked={tried === "steam"}
				>
					<PlayerPicture
						className="size-24 md:size-36"
						player={{ avatar: saved?.steamAvatar ?? null, name }}
					/>
				</AvatarTile>
				<AvatarTile
					name="Titan 3D"
					note={titanNote(titan)}
					onPick={() => setSide("titan")}
					picked={tried === "titan"}
				>
					<TitanPicture flair={flair} look={titan} steamId={steamId} />
				</AvatarTile>
			</fieldset>
			{tried === "titan" ? (
				<>
					<ClassChoices onPick={setClass} picked={titan.tfClass} />
					{flair ? <BackdropNote flair={flair} /> : null}
				</>
			) : null}
		</>
	);
	const action = (
		<Button
			busy={save.isPending}
			disabled={!ready || wearing}
			onClick={() => save.mutate()}
		>
			{wearing ? <CheckIcon aria-hidden="true" /> : null}
			{wearing ? "Wearing" : "Use this avatar"}
		</Button>
	);

	if (phone) {
		return (
			<BottomSheet onOpenChange={close} open={open} title="Avatar">
				<SheetBody className="space-y-4 px-4 py-3">{choices}</SheetBody>
				<SheetFooter className="grid px-4">{action}</SheetFooter>
			</BottomSheet>
		);
	}
	return (
		<Dialog onOpenChange={close} open={open}>
			<DialogContent className="gap-5 p-6 sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Avatar</DialogTitle>
					<DialogDescription>
						The picture next to your name everywhere on titan.tf.
					</DialogDescription>
				</DialogHeader>
				<div className="max-h-[min(36rem,70dvh)] space-y-5 overflow-y-auto overscroll-contain p-1">
					{choices}
				</div>
				<div className="flex justify-end">{action}</div>
			</DialogContent>
		</Dialog>
	);
}
