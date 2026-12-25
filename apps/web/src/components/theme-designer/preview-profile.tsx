"use client";

import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { FollowCounts } from "@hype/contracts/follows";
import { OWN_THEME_ID, type ThemeLook } from "@hype/contracts/theme-look";
import { readableLook } from "@hype/contracts/theme-readable";
import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { ProfileBanner } from "@/components/flair/profile-banner";
import { ThemeScene } from "@/components/flair/theme-scene";
import { ThemeScope } from "@/components/flair/theme-scope";
import { PageContainer } from "@/components/site/page-header";
import { SubNav } from "@/components/site/sub-nav";
import { AuthorAvatar } from "@/components/social/author";
import { ProfileHeader } from "@/components/social/profile-header";
import { PROFILE_PAGES, profileHref } from "@/config/profile-pages";
import { api } from "@/lib/api-client";
import { isFullProfile, type ProfileRead } from "@/lib/seo-schema-social";

/** The player the preview shows. */
export interface PreviewPlayer {
	avatar: string;
	name: string;
	nameColor?: string | null;
	/** Empty for a visitor who is not signed in. */
	steamId: string;
}

/** The loadout with the unsaved look in its theme slot. */
export const wearingLook = (
	flair: FlairLoadout | null | undefined,
	look: ThemeLook
): FlairLoadout => ({
	...flair,
	own: { id: "preview", look: readableLook(look).look },
	theme: OWN_THEME_ID,
	themeOver: undefined,
});

/** The tabs of every profile; Chat is for staff. */
const tabsOf = (steamId: string) =>
	PROFILE_PAGES.filter(({ id }) => id !== "chat").map(({ id, title }) => ({
		active: id === "activity",
		href: profileHref(steamId, id),
		title,
	}));

function Card({ children }: { children: ReactNode }) {
	return (
		<div className="space-y-3 rounded-2xl bg-card p-4 text-card-foreground">
			{children}
		</div>
	);
}

/** Two cards that show every color, and say so. */
function SampleCards({
	flair,
	player,
}: {
	flair: FlairLoadout;
	player: PreviewPlayer;
}) {
	return (
		<div className="grid gap-4 md:grid-cols-2">
			<Card>
				<div className="flex items-center gap-3">
					<AuthorAvatar author={{ ...player, flair, plus: true }} />
					<div className="min-w-0">
						<PlayerName
							className="block truncate font-semibold"
							flair={flair}
							nameColor={player.nameColor}
							steamId={player.steamId}
						>
							{player.name}
						</PlayerName>
						<p className="text-muted-foreground text-xs">Just now</p>
					</div>
				</div>
				<p className="text-sm">This is how your posts look in your theme.</p>
			</Card>
			<Card>
				<h2 className="font-semibold">A heading</h2>
				<p className="text-muted-foreground text-sm">
					Quiet text, with a link in it, like{" "}
					<span className="text-primary underline underline-offset-4">
						this link
					</span>
					.
				</p>
				<Progress aria-label="A progress bar" value={60} />
				<div className="flex gap-2 border-t pt-3">
					<Button tabIndex={-1}>Follow</Button>
					<Button tabIndex={-1} variant="secondary">
						Message
					</Button>
				</div>
			</Card>
		</div>
	);
}

/** The top of a profile for a visitor who has none here. */
function SampleHeader({
	flair,
	player,
}: {
	flair: FlairLoadout;
	player: PreviewPlayer;
}) {
	return (
		<header className="-mx-[calc(1rem+var(--page-side,0rem))] md:mx-0">
			<ProfileBanner
				className="h-32 sm:h-44 md:h-56 md:rounded-xl"
				flair={flair}
				steamId={player.steamId}
			/>
			<div className="px-[calc(1rem+var(--page-side,0rem))] md:px-6">
				<div
					className="flex items-start justify-between gap-3"
					data-slot="profile-top"
				>
					<div
						className="relative -mt-11 rounded-full bg-background p-1 md:-mt-[4.375rem] md:p-1.5"
						data-slot="profile-face"
					>
						<AuthorAvatar
							author={{ ...player, flair, plus: true }}
							className="size-20 md:size-32"
							context="profile"
						/>
					</div>
				</div>
				<p
					className="theme-name mt-2 font-bold text-2xl"
					data-slot="profile-details"
				>
					<PlayerName
						context="profile"
						flair={flair}
						nameColor={player.nameColor}
						steamId={player.steamId}
					>
						{player.name}
					</PlayerName>
				</p>
			</div>
		</header>
	);
}

export const OWN_PROFILE_KEY = ["theme-designer", "profile"] as const;

/** The member's own profile, read the way its page reads it. */
export const useOwnProfile = (steamId: string) =>
	useQuery({
		enabled: steamId !== "",
		queryFn: () => api.get<ProfileRead>(`/api/social/profiles/${steamId}`),
		queryKey: [...OWN_PROFILE_KEY, steamId],
		staleTime: Number.POSITIVE_INFINITY,
	});

/** The member's profile and how many follow it. */
export function usePreviewProfile(steamId: string) {
	const profile = useOwnProfile(steamId);
	const follows = useQuery({
		enabled: steamId !== "",
		queryFn: () =>
			api.get<FollowCounts>(`/api/social/follows/${steamId}/counts`),
		queryKey: ["theme-designer", "follows", steamId],
		staleTime: Number.POSITIVE_INFINITY,
	});
	return {
		follows: follows.data ?? null,
		pending: steamId !== "" && profile.isPending,
		profile: profile.data,
	};
}

/** The top of the player's profile in `flair`, or of a visitor's. */
export function PreviewHeader({
	flair,
	player,
	read: { follows, pending, profile },
}: {
	flair: FlairLoadout;
	player: PreviewPlayer;
	read: ReturnType<typeof usePreviewProfile>;
}) {
	if (pending) {
		return <Skeleton className="h-72 w-full rounded-xl" />;
	}
	return profile && isFullProfile(profile) ? (
		<ProfileHeader
			data={{ ...profile, user: { ...profile.user, flair } }}
			follows={follows}
		/>
	) : (
		<SampleHeader flair={flair} player={player} />
	);
}

/** A page of the site in the player's look, theme and all, for the frame. */
export const PreviewPage = ({
	children,
	flair,
	steamId,
}: {
	children: ReactNode;
	flair: FlairLoadout;
	steamId: string;
}) => (
	<ThemeScope
		className="[&_.theme-scene::after]:hidden! min-h-dvh px-(--page-side) pt-(--page-top) [--page-side:0.5rem] [--page-top:1.5rem] md:[--page-side:1rem] md:[--page-top:2.5rem] xl:[--page-side:0rem]"
		flair={flair}
		own
	>
		<ThemeScene flair={flair} steamId={steamId} />
		<PageContainer className="theme-sheet space-y-4">{children}</PageContainer>
	</ThemeScope>
);

/** The member's profile in the look being made: header, tabs and two cards. */
export function PreviewProfile({
	flair,
	look,
	player,
}: {
	/** What the member wears besides the theme, for a hat or a medal. */
	flair: FlairLoadout;
	look: ThemeLook;
	player: PreviewPlayer;
}) {
	const read = usePreviewProfile(player.steamId);
	const worn = wearingLook(read.profile?.user.flair ?? flair, look);
	return (
		<PreviewPage flair={worn} steamId={player.steamId}>
			<PreviewHeader flair={worn} player={player} read={read} />
			<SubNav items={tabsOf(player.steamId)} label="Profile" prefetch={false} />
			<SampleCards flair={worn} player={player} />
		</PreviewPage>
	);
}
