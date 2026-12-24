import { themeSetIds, wearFlairSet } from "@hype/contracts/flair-catalog";
import type { ReactNode } from "react";

import { isThemed } from "@/components/flair/flair-model";
import { ThemeScene } from "@/components/flair/theme-scene";
import { ThemeScope } from "@/components/flair/theme-scope";
import { ThemeTryBarLazy } from "@/components/flair/theme-try-bar-lazy";
import { PageContainer } from "@/components/site/page-header";
import { isFullProfile, type ProfileRead } from "@/lib/seo-schema-social";

/** The owner's profile in the whole set of the theme they try on (#1616). */
export function inTheme(
	data: ProfileRead,
	theme: string | undefined
): ProfileRead {
	return theme && isFullProfile(data) && data.isOwner
		? {
				...data,
				user: {
					...data.user,
					flair: wearFlairSet(data.user.flair ?? {}, themeSetIds(theme)),
				},
			}
		: data;
}

/**
 * The page around a profile. A worn theme draws its scene behind it and puts
 * the profile on a sheet in the theme's colours (flair-themes.css).
 */
export function ProfileFrame({
	children,
	data,
	trying,
}: {
	children: ReactNode;
	data: ProfileRead;
	trying: string | undefined;
}) {
	const { flair, steamId } = data.user;
	const own = isFullProfile(data) && data.isOwner;
	return (
		<ThemeScope flair={flair} own={own}>
			<ThemeScene flair={flair} steamId={steamId} />
			<PageContainer
				className={isThemed(flair) ? "theme-sheet space-y-4" : "space-y-4"}
			>
				{children}
			</PageContainer>
			{own && trying ? <ThemeTryBarLazy id={trying} steamId={steamId} /> : null}
		</ThemeScope>
	);
}
