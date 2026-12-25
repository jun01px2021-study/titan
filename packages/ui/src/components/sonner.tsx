"use client";

import {
	CheckIcon,
	InfoIcon,
	Loader2Icon,
	TriangleAlertIcon,
	XIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/*
 * Toasts look like the site's floating announcement pill: an inverted
 * capsule (ink on light, white on dark), bold text, a soft drop shadow and
 * no outline. The type shows as a filled round badge in its state colour,
 * and the closing timer is a ring around it in the same colour. They sit
 * at the top centre, clear of the announcement pill and the phone tab bar.
 * Toasts with art, a label or a link use the same capsule (toast-card.tsx).
 * A toast is as wide as what it says, up to `--width` (#2048).
 * Styles: `.cn-toast` and `.cn-toast-card` in styles/toast.css.
 */
const badge = (icon: React.ReactNode) => (
	<span className="cn-toast-badge">{icon}</span>
);

const FRONT = '[data-sonner-toast][data-front="true"]';

/**
 * Keeps the width of the front toast in `--front-toast-width`, as Sonner does
 * its height, so the toasts behind it do not stick out (styles/toast.css).
 */
function watchFront(section: HTMLElement | null) {
	if (!section) {
		return;
	}
	let front: HTMLElement | null = null;
	const size = new ResizeObserver(() => {
		if (front) {
			section.style.setProperty(
				"--front-toast-width",
				`${front.offsetWidth}px`
			);
		}
	});
	const find = () => {
		const now = section.querySelector<HTMLElement>(FRONT);
		if (now !== front) {
			size.disconnect();
			front = now;
			if (front) {
				size.observe(front);
			}
		}
	};
	const stack = new MutationObserver(find);
	stack.observe(section, {
		attributeFilter: ["data-front"],
		childList: true,
		subtree: true,
	});
	find();
	return () => {
		stack.disconnect();
		size.disconnect();
	};
}

const Toaster = ({ ...props }: ToasterProps) => {
	const { theme = "system" } = useTheme();

	return (
		<Sonner
			className="toaster group"
			gap={10}
			icons={{
				error: badge(<XIcon strokeWidth={3} />),
				info: badge(<InfoIcon strokeWidth={2.75} />),
				loading: badge(
					<Loader2Icon className="animate-spin" strokeWidth={2.75} />
				),
				success: badge(<CheckIcon strokeWidth={3} />),
				warning: badge(<TriangleAlertIcon strokeWidth={2.75} />),
			}}
			position="top-center"
			ref={watchFront}
			style={
				{
					"--border-radius": "1.75rem",
					"--normal-bg": "var(--foreground)",
					"--normal-border": "transparent",
					"--normal-text": "var(--background)",
					"--width": "min(24rem, calc(100vw - 2rem))",
				} as React.CSSProperties
			}
			theme={theme as ToasterProps["theme"]}
			toastOptions={{
				classNames: {
					description: "cn-toast-description",
					icon: "cn-toast-icon",
					title: "cn-toast-title",
					toast: "cn-toast",
				},
			}}
			{...props}
		/>
	);
};

export { Toaster };
