"use client";

import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { type Device, fitFrame } from "./fit-frame";
import {
	followPage,
	type PreviewSiteTheme,
	setDark,
	setSiteTheme,
} from "./page-styles";

/** A stylesheet that never answers does not keep the preview hidden. */
const STYLES_WAIT_MS = 4000;

/** The size of an element, null until it was measured. */
function useBox() {
	const ref = useRef<HTMLDivElement>(null);
	const [box, setBox] = useState<{ height: number; width: number } | null>(
		null
	);
	useEffect(() => {
		const element = ref.current;
		if (!element) {
			return;
		}
		const observer = new ResizeObserver(([entry]) => {
			if (entry) {
				const { height, width } = entry.contentRect;
				setBox(height > 0 && width > 0 ? { height, width } : null);
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return { box, ref };
}

/** The document inside the frame, dressed like the page around it. */
function useFrameDocument(dark: boolean, siteTheme?: PreviewSiteTheme | null) {
	const ref = useRef<HTMLIFrameElement>(null);
	const [page, setPage] = useState<Document | null>(null);
	const [ready, setReady] = useState(false);
	const wanted = useRef({ dark, siteTheme });
	const dress = useRef<(() => void) | null>(null);

	useEffect(() => {
		const target = ref.current?.contentDocument;
		if (!target) {
			return;
		}
		// An empty frame starts in quirks mode, where sizes differ.
		target.open();
		target.write("<!doctype html><html><head></head><body></body></html>");
		target.close();
		const show = () => setReady(true);
		const timer = setTimeout(show, STYLES_WAIT_MS);
		const following = followPage(target, {
			onReady: show,
			onRoot: () => {
				setDark(target, wanted.current.dark);
				setSiteTheme(target, wanted.current.siteTheme);
			},
		});
		dress.current = following.dress;
		setPage(target);
		return () => {
			clearTimeout(timer);
			dress.current = null;
			following.stop();
		};
	}, []);

	useEffect(() => {
		wanted.current = { dark, siteTheme };
		// Starts from the page's own look, which a preview's theme covered.
		dress.current?.();
	}, [dark, siteTheme]);

	return { page, ready, ref };
}

/**
 * `children` as a page of their own, on a desktop or on a phone, in light or
 * in dark, scaled to the room there is. Nothing in it can be pressed.
 */
export function PreviewFrame({
	children,
	className,
	dark,
	device,
	fill,
	siteTheme,
	title,
}: {
	children: ReactNode;
	className?: string;
	dark: boolean;
	device: Device;
	/** The box is the phone's own screen: no smaller phone inside it. */
	fill: boolean;
	/** The website's theme in it, null for none; else the page's own (#1891). */
	siteTheme?: PreviewSiteTheme | null;
	title: string;
}) {
	const { box, ref } = useBox();
	const frame = useFrameDocument(dark, siteTheme);
	const size = box && fitFrame(box, device, fill);
	return (
		<div className={cn("relative overflow-hidden", className)} ref={ref}>
			<iframe
				className={cn(
					"absolute border-0 bg-background transition-opacity duration-200",
					device === "phone" && !fill && "rounded-[2.5rem] shadow-xl",
					frame.ready && size ? "opacity-100" : "opacity-0"
				)}
				ref={frame.ref}
				style={
					size
						? {
								height: size.height,
								left: (box.width - size.width * size.scale) / 2,
								top: (box.height - size.height * size.scale) / 2,
								transform: `scale(${size.scale})`,
								transformOrigin: "0 0",
								width: size.width,
							}
						: undefined
				}
				tabIndex={-1}
				title={title}
			/>
			{frame.page
				? createPortal(<div inert>{children}</div>, frame.page.body)
				: null}
		</div>
	);
}
