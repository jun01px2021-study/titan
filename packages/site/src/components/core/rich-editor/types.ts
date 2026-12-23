import type { ItemTarget } from "@hype/contracts/item-mentions";
import type { PageTarget } from "@hype/contracts/page-mentions";

/** What a toolbar outside the editor can ask of it (`onReady` hands it over). */
export interface RichEditorHandle {
	focus: () => void;
	insertImage: (url: string, alt?: string) => void;
	/** An item at the caret, shown as an item card once posted (#1429). */
	insertItem: (name: string, target: ItemTarget) => void;
	/** A link on the selection, or the address itself when nothing is selected. */
	insertLink: (url: string) => void;
	/** A page at the caret, shown as its live card once posted (#1757). */
	insertPage: (target: PageTarget) => void;
	insertRule: () => void;
	/** Plain text at the caret: emotes, mentions, embeds. */
	insertText: (text: string) => void;
	/** An `@` at the caret, which opens the player picker (#770). */
	startMention: () => void;
	toggleCodeBlock: () => void;
	toggleHeading: (level: 1 | 2 | 3 | 4 | 5 | 6) => void;
	toggleList: (style: "disc" | "decimal") => void;
	toggleMark: (mark: "bold" | "italic" | "strikethrough" | "code") => void;
	toggleQuote: () => void;
	/**
	 * The forum's own tags around the selection (`[spoiler]…[/spoiler]`), or
	 * around `fallback` when nothing is selected. They stay text: the preview
	 * under the editor shows what they turn into.
	 */
	wrapText: (before: string, after: string, fallback: string) => void;
}

export interface RichEditorProps {
	"aria-describedby"?: string;
	"aria-invalid"?: boolean;
	"aria-label"?: string;
	autoFocus?: boolean;
	className?: string;
	id?: string;
	onChange: (markdown: string) => void;
	/**
	 * Takes pasted and dropped pictures instead of the editor, which then does
	 * not put them in the text: a composer that shows them below it.
	 */
	onPictures?: (files: File[]) => void;
	/** The editor's commands, for a toolbar outside it. */
	onReady?: (handle: RichEditorHandle) => void;
	/** `@` finds pages too (#1757): this text shows them as cards. */
	pages?: boolean;
	placeholder?: string;
	/**
	 * Classes that draw the text as it will look once posted. Posts are the
	 * default; the forum passes its own.
	 */
	typography?: string;
	/** The draft as the site's Markdown. */
	value: string;
}
