import { findFlairItem } from "@hype/contracts/flair-catalog";
import type { Metadata } from "next";

import { ProfilePage, profileMetadata } from "@/components/social/profile-page";

/** `?present=<gift id>` from a "You have a present" notification. */
const GIFT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/u;

/** `?try=theme-titan`: "Try on my profile" of a profile theme (#1616). */
const themeParam = (id: string | string[] | undefined): string | undefined =>
	typeof id === "string" && findFlairItem(id)?.kind === "theme"
		? id
		: undefined;

interface Props {
	params: Promise<{ steamId: string }>;
}

interface PageProps extends Props {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { steamId } = await params;
	return profileMetadata(steamId, "activity");
}

/** A player's profile, on its Activity tab. */
export default async function UserProfilePage({
	params,
	searchParams,
}: PageProps) {
	const [{ steamId }, { present, try: trying }] = await Promise.all([
		params,
		searchParams,
	]);
	return (
		<ProfilePage
			place="activity"
			present={
				typeof present === "string" && GIFT_ID_RE.test(present)
					? present
					: undefined
			}
			steamId={steamId}
			trying={themeParam(trying)}
		/>
	);
}
