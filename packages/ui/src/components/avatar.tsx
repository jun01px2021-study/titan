"use client";

import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { cn } from "cn";
import * as React from "react";

/** The avatar's own box, for the picture inside it. */
const AvatarBox =
	React.createContext<React.RefObject<HTMLSpanElement | null> | null>(null);

/** Pictures load this far before they scroll into view, in boxes too. */
const NEAR = { rootMargin: "800px", scrollMargin: "800px" };
/** One observer for every avatar on the page: what to do when its box is near. */
const waiting = new WeakMap<Element, () => void>();
let nearby: IntersectionObserver | null = null;
/** Pictures this tab has loaded already: they show at once, with no wait. */
const loaded = new Set<string>();

// A function of the module: written inside whenNear(), it would hold the first
// avatar, and with it the whole page it was on (#1819).
function onNear(entries: IntersectionObserverEntry[]) {
	for (const { isIntersecting, target } of entries) {
		if (isIntersecting) {
			nearby?.unobserve(target);
			waiting.get(target)?.();
		}
	}
}

function whenNear(box: Element, load: () => void): () => void {
	nearby ??= new IntersectionObserver(onNear, NEAR);
	waiting.set(box, load);
	nearby.observe(box);
	return () => {
		nearby?.unobserve(box);
		waiting.delete(box);
	};
}

/**
 * Whether the picture may load. Base UI loads it the moment the avatar is on
 * the page, so a board of 100 players asked for 100 pictures at once, most of
 * them far below the screen (#1459). Until then the fallback shows, as it does
 * while a picture loads.
 */
function useMayLoad(src: string | undefined): boolean {
	const box = React.useContext(AvatarBox);
	const [near, setNear] = React.useState(false);
	const may = near || (src !== undefined && loaded.has(src));
	React.useEffect(() => {
		if (may) {
			return;
		}
		const el = box?.current;
		if (!el || typeof IntersectionObserver === "undefined") {
			setNear(true);
			return;
		}
		return whenNear(el, () => setNear(true));
	}, [box, may]);
	return may;
}

function Avatar({
	className,
	size = "default",
	...props
}: AvatarPrimitive.Root.Props & {
	size?: "default" | "sm" | "lg";
}) {
	const box = React.useRef<HTMLSpanElement>(null);
	return (
		<AvatarBox value={box}>
			<AvatarPrimitive.Root
				className={cn(
					// Isolated: a ring that blends with the page makes the browser draw
					// the whole page panel as one group, and its blur is gone (#2157).
					"group/avatar relative isolate flex size-8 shrink-0 select-none rounded-full after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
					className
				)}
				data-size={size}
				data-slot="avatar"
				ref={box}
				{...props}
			/>
		</AvatarBox>
	);
}

function AvatarImage({
	className,
	onLoadingStatusChange,
	src,
	...props
}: AvatarPrimitive.Image.Props) {
	const file = typeof src === "string" ? src : undefined;
	const mayLoad = useMayLoad(file);
	return (
		<AvatarPrimitive.Image
			className={cn(
				"aspect-square size-full rounded-full object-cover",
				className
			)}
			data-slot="avatar-image"
			onLoadingStatusChange={(status) => {
				if (file && status === "loaded") {
					loaded.add(file);
				}
				onLoadingStatusChange?.(status);
			}}
			src={mayLoad ? src : undefined}
			{...props}
		/>
	);
}

function AvatarFallback({
	className,
	...props
}: AvatarPrimitive.Fallback.Props) {
	return (
		<AvatarPrimitive.Fallback
			className={cn(
				"flex size-full items-center justify-center rounded-full bg-muted text-muted-foreground text-sm group-data-[size=sm]/avatar:text-xs",
				className
			)}
			data-slot="avatar-fallback"
			{...props}
		/>
	);
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			className={cn(
				"absolute right-0 bottom-0 z-10 inline-flex select-none items-center justify-center rounded-full bg-primary text-primary-foreground bg-blend-color ring-2 ring-background",
				"group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
				"group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
				"group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
				className
			)}
			data-slot="avatar-badge"
			{...props}
		/>
	);
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"group/avatar-group flex -space-x-2 has-data-[size=lg]:[--count-icon:1.25rem] has-data-[size=lg]:[--count:2.5rem] has-data-[size=sm]:[--count-icon:0.75rem] has-data-[size=sm]:[--count:1.5rem] *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
				className
			)}
			data-slot="avatar-group"
			{...props}
		/>
	);
}

function AvatarGroupCount({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"relative flex size-(--count,2rem) shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground text-sm ring-2 ring-background [&>svg]:size-(--count-icon,1rem)",
				className
			)}
			data-slot="avatar-group-count"
			{...props}
		/>
	);
}

export {
	Avatar,
	AvatarBadge,
	AvatarFallback,
	AvatarGroup,
	AvatarGroupCount,
	AvatarImage,
};
