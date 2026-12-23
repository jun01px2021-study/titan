import { LIST_MEMORY_SCRIPT } from "@hype/ui/lib/list-memory";

/** Keeps a list with saved choices unseen until they are back (#1623). */
export function ListMemoryScript({ nonce }: { nonce?: string }) {
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script of this repo, no user data.
			dangerouslySetInnerHTML={{ __html: LIST_MEMORY_SCRIPT }}
			nonce={nonce}
		/>
	);
}
