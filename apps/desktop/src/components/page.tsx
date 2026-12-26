import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "cn";
import {
	type CSSProperties,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useSyncExternalStore,
} from "react";

import { restoreScroll } from "../lib/view-restore";
import "./page.css";

/*
 * Pages scroll under their header, as in Backstage: the header floats over
 * the top of the page body, and a veil (page.css) fades and blurs what
 * passes under it. On Windows and macOS the page also runs up under the
 * window buttons (#710): the header starts `--ln-caption-room` lower. The header's height is measured here and added back as
 * room at the top of the scroll area, so the content starts fully in view.
 * One page shows at a time, so one height is kept: 0 while none has a header.
 */
let headerHeight = 0;
const headerWatchers = new Set<() => void>();

function setHeaderHeight(height: number) {
	if (height !== headerHeight) {
		headerHeight = height;
		for (const notify of headerWatchers) {
			notify();
		}
	}
}

function watchHeader(notify: () => void) {
	headerWatchers.add(notify);
	return () => {
		headerWatchers.delete(notify);
	};
}

const useHeaderHeight = () =>
	useSyncExternalStore(watchHeader, () => headerHeight);

export function PageHeader({
	actions,
	description,
	title,
}: {
	actions?: ReactNode;
	description?: ReactNode;
	title: string;
}) {
	const ref = useRef<HTMLElement>(null);
	const height = useHeaderHeight();
	useLayoutEffect(() => {
		const header = ref.current;
		if (!header) {
			return;
		}
		const measure = () =>
			setHeaderHeight(Math.ceil(header.getBoundingClientRect().height));
		measure();
		const observer = new ResizeObserver(measure);
		// The border box: the window buttons' room is top padding, which
		// grows when the caption mode arrives (a content-box watch misses it).
		observer.observe(header, { box: "border-box" });
		return () => {
			observer.disconnect();
			setHeaderHeight(0);
		};
	}, []);
	return (
		<header
			className="ln-header relative z-[2] flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-8 pt-[calc(var(--ln-caption-room,0px)+2rem)]"
			ref={ref}
			style={{ marginBottom: -height }}
		>
			{/* The title keeps its line: the buttons go under it when both don't fit,
			    and the line under it never decides that. */}
			<div className="min-w-0 grow">
				<h1 className="font-display font-extrabold text-[2rem] uppercase leading-none tracking-tight">
					{title}
				</h1>
				{description ? (
					<p className="mt-2 w-0 min-w-full truncate text-muted-foreground text-sm">
						{description}
					</p>
				) : null}
			</div>
			{actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
		</header>
	);
}

/**
 * The scrolling page area. It spans the whole width next to the sidebar;
 * pages split wide content into columns with container queries (`@5xl:`)
 * against this width, which also follows the sidebar's size. Classes on
 * PageBody itself match the app's <main> container (a container query never
 * matches the element it is on); classes inside it match PageBody.
 *
 * It sits in a frame that holds the veil over its top edge: the header's
 * height and 1.6rem more under a header, the window buttons' room and a short
 * fade on a page without one. That veil is the page's top edge, so the shared
 * scroll fade (#1120) only fades its bottom edge.
 */
export function PageBody({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	const header = useHeaderHeight();
	const body = useRef<HTMLDivElement>(null);
	// The window was rebuilt from the tray (#1101): back where it was.
	useLayoutEffect(() => restoreScroll(body.current), []);
	const room =
		header > 0
			? ({
					"--ln-header-room": `calc(${header}px + 1.6rem)`,
				} as CSSProperties)
			: undefined;
	return (
		<div
			className="ln-page relative flex min-h-0 flex-1 flex-col"
			data-under-header={header > 0 ? "" : undefined}
			style={room}
		>
			<div aria-hidden="true" className="ln-page-veil" data-slot="page-veil" />
			<div
				className={cn(
					"@container scroll-fade-b isolate min-h-0 flex-1 overflow-y-auto px-8 pt-1 pb-8",
					className
				)}
				data-slot="page-body"
				ref={body}
			>
				{children}
			</div>
		</div>
	);
}

const STAT_FIGURE =
	"ln-figure truncate whitespace-nowrap font-display font-extrabold text-[1.625rem] max-lg:text-[1.375rem]";
const STAT_LABEL =
	"mt-1.5 font-semibold text-[11px] text-muted-foreground uppercase tracking-[0.08em]";

/**
 * A big figure over a small capital label, as on the website's front page.
 * `full` is the exact value of a figure shown short ("$1.2M"): it is what a
 * screen reader hears, and it shows on hover or focus.
 */
export function Stat({
	className,
	full,
	label,
	value,
}: {
	className?: string;
	full?: string;
	label: string;
	value: ReactNode;
}) {
	const card = cn(
		"min-w-0 rounded-2xl bg-card px-5 py-4 max-lg:px-4",
		className
	);
	if (full === undefined || full === value) {
		return (
			<div className={card}>
				<div className={STAT_FIGURE}>{value}</div>
				<div className={STAT_LABEL}>{label}</div>
			</div>
		);
	}
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<div
						className={cn(
							card,
							"outline-none focus-visible:ring-2 focus-visible:ring-ring"
						)}
						// biome-ignore lint/a11y/noNoninteractiveTabindex: the exact value shows on focus, as on hover.
						tabIndex={0}
					/>
				}
			>
				<div className={STAT_FIGURE}>
					<span aria-hidden="true">{value}</span>
					<span className="sr-only">{full}</span>
				</div>
				<div className={STAT_LABEL}>{label}</div>
			</TooltipTrigger>
			<TooltipContent>
				{label}: {full}
			</TooltipContent>
		</Tooltip>
	);
}

export function Dot({ tone }: { tone: "ok" | "warn" | "off" | "err" }) {
	return (
		<span
			aria-hidden
			className={cn(
				"inline-block size-2 shrink-0 rounded-full",
				tone === "ok" && "bg-success",
				tone === "warn" && "bg-warning",
				tone === "err" && "bg-destructive",
				tone === "off" && "bg-muted-foreground/40"
			)}
		/>
	);
}
