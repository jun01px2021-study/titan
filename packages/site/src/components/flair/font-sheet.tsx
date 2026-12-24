/**
 * The stylesheet of one theme font (#1835). React puts it in the head of the
 * page it is drawn on, once however often it is used.
 */
export function FontSheet({ href }: { href: string }) {
	return (
		<link
			href={href}
			// biome-ignore lint/suspicious/noUnknownAttribute: React's own, it moves the link to the head
			precedence="theme-font"
			rel="stylesheet"
		/>
	);
}
