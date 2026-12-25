"use client";

import { linkTargetProps } from "@hype/contracts/own-site";
import Link from "next/link";
import { type ComponentProps, startTransition, useState } from "react";

import { isLite } from "@/lib/a11y";

/**
 * A link of the app shell (rail, drawer, bottom tabs, balances) that
 * prefetches its page on intent only: pointing at it, focusing it or the
 * first touch. Next's default prefetched every link in view, which made each
 * page load 24 (signed out) to 40 (signed in) route requests for pages
 * nobody had asked for. The pattern is next/link's own (docs: Link,
 * "Prefetching on hover"): `prefetch={false}` until the intent, then the
 * default, which prefetches at once because the link is in view.
 * Low performance mode loads a page only when it is opened.
 * A menu may hold an address elsewhere (Discord): that opens a new tab.
 */
export function IntentLink({
	onFocus,
	onMouseEnter,
	onTouchStart,
	...props
}: Omit<ComponentProps<typeof Link>, "prefetch">) {
	const [intent, setIntent] = useState(false);
	const mean = () => setIntent(!isLite());
	return (
		<Link
			{...(typeof props.href === "string" ? linkTargetProps(props.href) : {})}
			{...props}
			onFocus={(event) => {
				// The key press shows first (the ring, the rail that opens), then
				// the page is loaded ahead (#1459).
				startTransition(mean);
				onFocus?.(event);
			}}
			onMouseEnter={(event) => {
				mean();
				onMouseEnter?.(event);
			}}
			onTouchStart={(event) => {
				mean();
				onTouchStart?.(event);
			}}
			prefetch={intent ? null : false}
		/>
	);
}
