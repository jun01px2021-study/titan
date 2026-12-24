"use client";

import { SITE_THEMES, siteThemeItemId } from "@hype/contracts/site-themes";
import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";

import { siteShopHref } from "@/components/commerce/shop-filters";
import { TRY_THUMB, TryBar } from "@/components/flair/try-bar";
import { useLook } from "@/hooks/use-look";
import { SiteThemeThumb } from "./site-theme-thumb";
import { secondsLeft, stopTry, useTrial } from "./try-store";
import { useOwnedSiteThemes, useWearSiteTheme } from "./use-wear-site-theme";

/** "42 seconds left", counted down each second. */
function TimeLeft({ until }: { until: number }) {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const tick = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(tick);
	}, []);
	const seconds = secondsLeft(until, now);
	return (
		<span className="tabular-nums">
			{seconds} {seconds === 1 ? "second" : "seconds"} left. Only you see it.
		</span>
	);
}

/**
 * While a site theme is tried on (#1784, try-store.ts), on every page: how long
 * it stays, Buy (or Wear it for an owner) and Stop. Wearing it ends the try.
 */
export function SiteThemeTryBar() {
	const trial = useTrial();
	const { look } = useLook();
	const owned = useOwnedSiteThemes();
	const { mutate } = useWearSiteTheme();
	const worn = trial !== null && look.siteTheme === trial.theme;
	useEffect(() => {
		if (worn) {
			stopTry();
		}
	}, [worn]);
	const theme = SITE_THEMES.find(({ id }) => id === trial?.theme);
	if (!(trial && theme) || worn) {
		return null;
	}
	const itemId = siteThemeItemId(theme.id);
	return (
		<TryBar
			label="Trying a site theme"
			name={theme.name}
			note={<TimeLeft key={trial.until} until={trial.until} />}
			thumb={<SiteThemeThumb className={TRY_THUMB} theme={theme.id} />}
		>
			<Button onClick={stopTry} variant="ghost">
				Stop
			</Button>
			{owned?.includes(theme) ? (
				<Button onClick={() => mutate(itemId)}>Wear it</Button>
			) : null}
			{owned && !owned.includes(theme) ? (
				<Button
					nativeButton={false}
					render={<Link href={siteShopHref(`flair:${itemId}`) as Route} />}
				>
					Buy
				</Button>
			) : null}
		</TryBar>
	);
}
