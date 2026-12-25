"use client";

import {
	type MouseEvent,
	type ReactNode,
	type SyntheticEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

/**
 * One question of the landing page's "Asked a lot." list: a native
 * details/summary row whose answer springs open and shut on the site's own
 * accordion springs (packages/ui springs.css), so the page loads no animation
 * library. Reduced motion and low performance mode make them instant there.
 */
export function LandingQuestion({
	children,
	question,
}: {
	children: ReactNode;
	question: string;
}) {
	// What the reader asked for. Drives the plus and minus sign at once.
	const [open, setOpen] = useState(false);
	// The details element's own open attribute. It stays set until the close
	// spring ends, so the answer is still there to animate away.
	const [shown, setShown] = useState(false);
	const openRef = useRef(open);
	const panelRef = useRef<HTMLDivElement>(null);
	const bodyRef = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		const wasOpen = openRef.current;
		openRef.current = open;
		const panel = panelRef.current;
		const body = bodyRef.current;
		if (!(panel && body) || open === wasOpen) {
			return;
		}
		// An open answer has no fixed height, so it follows the page's width. A
		// spring needs one to start from.
		if (panel.style.height === "auto") {
			panel.style.height = `${body.offsetHeight}px`;
		}
		// Reading the height also has the browser take in where the row stands
		// now; without that it would jump to the end.
		const full = body.offsetHeight;
		panel.style.height = open ? `${full}px` : "0px";
		body.style.opacity = open ? "1" : "0";
		let stale = false;
		// A browser without these springs has none running: it is done at once.
		Promise.allSettled(panel.getAnimations().map((a) => a.finished)).then(
			() => {
				if (stale) {
					return;
				}
				if (open) {
					panel.style.height = "auto";
				} else {
					setShown(false);
				}
			}
		);
		return () => {
			stale = true;
		};
	}, [open]);

	const onSummaryClick = (event: MouseEvent<HTMLElement>) => {
		event.preventDefault();
		if (open) {
			setOpen(false);
			return;
		}
		setShown(true);
		setOpen(true);
	};

	// The browser can open a details element on its own, for example to show
	// a find-in-page match in the answer. Follow it.
	const onToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
		if (event.currentTarget.open && !openRef.current) {
			setShown(true);
			setOpen(true);
		}
	};

	return (
		<details
			className="group border-foreground border-t-4"
			data-closing={shown && !open ? "" : undefined}
			data-state={open ? "open" : "closed"}
			onToggle={onToggle}
			open={shown}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: summary is the details element's native toggle, focusable and run by Enter and Space; the handler only delays the close for the spring. */}
			<summary
				className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-display font-extrabold text-2xl uppercase leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
				onClick={onSummaryClick}
			>
				{question}
				<span
					aria-hidden="true"
					className="relative size-5 shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-1 before:-translate-y-1/2 before:bg-current after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 after:bg-current after:transition-transform group-data-[state=open]:after:scale-y-0"
				/>
			</summary>
			{/* A closing answer pulls the rows below it up a little, well inside its
			    own bottom padding (spring-close-pull). */}
			<div
				className="h-0 overflow-hidden [--spring-pull-max:10px] [transition:height_var(--spring-close-dur)_var(--spring-close)] group-data-[closing]:[animation:spring-close-pull_var(--spring-close-dur)_linear] group-data-[state=open]:[transition:height_var(--spring-open-dur)_var(--spring-open)]"
				ref={panelRef}
			>
				<div
					className="opacity-0 [transition:opacity_var(--spring-fade-dur)_var(--spring-fade)]"
					ref={bodyRef}
				>
					<p className="max-w-2xl pb-5 text-muted-foreground leading-relaxed">
						{children}
					</p>
				</div>
			</div>
		</details>
	);
}
