import { PAGE_THEME_SCRIPT } from "@/lib/page-theme";

/** The light or dark theme on <html> before the first paint. */
export function PageThemeScript({ nonce }: { nonce?: string }) {
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script of this repo, no user data.
			dangerouslySetInnerHTML={{ __html: PAGE_THEME_SCRIPT }}
			nonce={nonce}
		/>
	);
}
