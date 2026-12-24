import type { ReactNode } from "react";

/**
 * The picture that fills a button or a link, under one name. Put it straight
 * inside, in place of an `aria-label` on the button: the words drawn in the
 * art ("New", "x2", the letters on a card) are part of the picture then, not
 * a text of the button that its name leaves out. It adds no box of its own.
 */
export function PictureLabel({
	children,
	label,
}: {
	children: ReactNode;
	label: string;
}) {
	return (
		<span aria-label={label} className="contents" role="img">
			{children}
		</span>
	);
}
