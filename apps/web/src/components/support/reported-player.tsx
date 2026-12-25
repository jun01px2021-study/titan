import { isSteamId64 } from "@hype/contracts/tf2-shared/steam-id64";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { InfoIcon } from "lucide-react";
import Link from "next/link";

import { profileHref, UserAvatar } from "@/components/core/user-chip";
import type { AuthorSummary } from "@/components/social/types";
import { REPORT_PAGES } from "@/config/report-pages";
import { apiGetOrNull } from "@/lib/api";
import type { ProfileRead } from "@/lib/seo-schema-social";

/** Who a report is about, from the page's address (#2061). */
export interface ReportedPlayer {
	/** Their Titan account; null when this Steam ID has none. */
	account: Pick<AuthorSummary, "avatar" | "name" | "steamId"> | null;
	steamId: string;
}

type Refused = "invalid" | "self";

/** The Steam ID of `?player=`, or undefined: anyone can write that address. */
export const askedSteamId = (
	player: string | string[] | undefined
): string | undefined =>
	typeof player === "string" && isSteamId64(player) ? player : undefined;

/** Looks up the player of `?player=`, or says why the form starts empty. */
export async function findReportedPlayer(
	player: string | string[] | undefined,
	viewerSteamId: string | null
): Promise<ReportedPlayer | Refused | null> {
	if (player === undefined) {
		return null;
	}
	const steamId = askedSteamId(player);
	if (!steamId) {
		return "invalid";
	}
	if (steamId === viewerSteamId) {
		return "self";
	}
	const profile = await apiGetOrNull<ProfileRead>(
		`/api/social/profiles/${steamId}`
	);
	return { account: profile?.user ?? null, steamId };
}

const REFUSED: Record<Refused, { text: string; title: string }> = {
	invalid: {
		text: "Fill in the name and the Steam ID below.",
		title: "This link has no valid Steam ID",
	},
	self: {
		text: "Fill in the player you want to report below.",
		title: "You cannot report yourself",
	},
};

/** Above the form: who it is about, so the right player is reported. */
export function ReportedPlayerNote({
	reported,
}: {
	reported: ReportedPlayer | Refused | null;
}) {
	if (!reported) {
		return null;
	}
	if (typeof reported === "string") {
		return (
			<Alert className="mb-6">
				<InfoIcon />
				<AlertTitle>{REFUSED[reported].title}</AlertTitle>
				<AlertDescription>{REFUSED[reported].text}</AlertDescription>
			</Alert>
		);
	}
	const { account, steamId } = reported;
	return (
		<div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl bg-tint p-3">
			{account ? (
				<UserAvatar
					className="size-10"
					user={{ avatar: account.avatar, name: account.name, steamId }}
				/>
			) : null}
			<div className="min-w-0 flex-1 text-sm">
				<p className="text-muted-foreground text-xs">You are reporting</p>
				<p className="truncate font-medium">
					{account ? (
						<Link
							className="underline-offset-4 hover:underline"
							href={profileHref(steamId)}
							prefetch={false}
						>
							{account.name || steamId}
						</Link>
					) : (
						"A player without a Titan account"
					)}
				</p>
				<p className="break-all text-muted-foreground text-xs">{steamId}</p>
			</div>
			<Link
				className="text-sm underline underline-offset-4"
				href={REPORT_PAGES.player.path}
				prefetch={false}
			>
				Report someone else
			</Link>
		</div>
	);
}
