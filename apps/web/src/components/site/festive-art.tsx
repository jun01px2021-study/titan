/*
 * The two festive nav pictures (#1334): a TF2 Smissmas gift box for Secret
 * Santa and a calendar with numbered doors for the Advent Calendar. Drawn for
 * 36px; every colour is a season token (seasonal.css), so both looks follow
 * the theme.
 */
const FRAME =
	"pointer-events-none absolute top-1/2 left-1/2 size-9 -translate-x-1/2 -translate-y-1/2";

/** A red gift box with a green and gold ribbon, snow on its lid. */
export function PresentArt() {
	return (
		<svg
			aria-hidden="true"
			className={FRAME}
			data-season-decor=""
			viewBox="0 0 40 40"
		>
			<path
				d="M8 19.5h24V34a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Z"
				fill="var(--season-gift)"
			/>
			<path d="M8 19.5h24v3.2H8Z" fill="var(--season-gift-shade)" />
			<path d="M16.8 19.5h6.4V36h-6.4Z" fill="var(--season-ribbon)" />
			<path d="M19 19.5h2V36h-2Z" fill="var(--season-gold)" />
			<path
				d="M19.5 12.5C16 5 8.5 3.6 8.2 7.6c-.3 3.4 6 5.4 11.3 4.9Z"
				fill="var(--season-ribbon)"
			/>
			<path
				d="M20.5 12.5C24 5 31.5 3.6 31.8 7.6c.3 3.4-6 5.4-11.3 4.9Z"
				fill="var(--season-ribbon)"
			/>
			<path
				d="M17 11C14.5 7.6 10.8 6.6 10.8 8.2c0 1.5 3.2 2.6 6.2 2.8ZM23 11c2.5-3.4 6.2-4.4 6.2-2.8 0 1.5-3.2 2.6-6.2 2.8Z"
				fill="var(--season-gift-shade)"
			/>
			<rect
				fill="var(--season-gift)"
				height="7"
				rx="1.5"
				width="28"
				x="6"
				y="13"
			/>
			<path d="M16.8 13h6.4v7h-6.4Z" fill="var(--season-ribbon)" />
			<path d="M19 13h2v7h-2Z" fill="var(--season-gold)" />
			<path
				d="M5.5 14.8c0-1.8 1.2-2.8 3-2.8h23c1.8 0 3 1 3 2.8 0 1.4-2 1.7-2.6.4-.8 2.2-3.4 2-4 .1-1 1.3-2.8 1.2-3.6-.1-1.2 1.5-3 1.5-4.2.1-1.3 2.5-4.3 2.2-5.2-.1-1 1.2-2.6 1.2-3.5-.1-.7 1.8-2.7 1.5-3.2-.1-.8 1.3-2.7 1.2-2.7-.2Z"
				fill="var(--season-snow-cap)"
				stroke="var(--season-snow-shade)"
				strokeWidth=".7"
			/>
			<circle cx="20" cy="11.3" fill="var(--season-gold)" r="2.5" />
		</svg>
	);
}

/** A calendar with doors 1 to 3 shut and one open, under a snowy roof. */
export function CalendarArt() {
	return (
		<svg
			aria-hidden="true"
			className={FRAME}
			data-season-decor=""
			viewBox="0 0 40 40"
		>
			<path
				d="M20 2.5 4.5 10.2V12.5h31v-2.3Z"
				fill="var(--season-gift-shade)"
			/>
			<rect
				fill="var(--season-board)"
				height="28"
				rx="2.5"
				width="28"
				x="6"
				y="9"
			/>
			<rect
				fill="var(--season-door)"
				height="10.5"
				rx="1"
				width="10.5"
				x="8.5"
				y="13"
			/>
			<rect
				fill="var(--season-gift)"
				height="10.5"
				rx="1"
				width="10.5"
				x="21"
				y="13"
			/>
			<rect
				fill="var(--season-gift)"
				height="10.5"
				rx="1"
				width="10.5"
				x="8.5"
				y="25"
			/>
			<rect
				fill="var(--season-gold)"
				height="10.5"
				rx="1"
				width="10.5"
				x="21"
				y="25"
			/>
			<path
				d="M26.25 26.6l1.1 2.5 2.7.3-2 1.8.6 2.7-2.4-1.4-2.4 1.4.6-2.7-2-1.8 2.7-.3Z"
				fill="var(--season-hat-trim)"
			/>
			<path d="M31.5 25l4 1.6v9.6l-4-.7Z" fill="var(--season-gift-shade)" />
			<text
				fill="var(--season-board)"
				fontSize="8.5"
				fontWeight="800"
				textAnchor="middle"
				x="13.75"
				y="21.3"
			>
				1
			</text>
			<text
				fill="var(--season-hat-trim)"
				fontSize="8.5"
				fontWeight="800"
				textAnchor="middle"
				x="26.25"
				y="21.3"
			>
				2
			</text>
			<text
				fill="var(--season-hat-trim)"
				fontSize="8.5"
				fontWeight="800"
				textAnchor="middle"
				x="13.75"
				y="33.3"
			>
				3
			</text>
			<path
				d="M20 1.5 2.8 9.3c-1.5.8-.9 2.9.8 2.7.6 1.3 2.2 1.2 2.8 0 1 .9 2.4.5 2.7-.9 1.3.7 2.7 0 2.8-1.4 1.3.5 2.5-.3 2.6-1.6 1.4.5 3 .1 3.5-1.2.7 1.9 3.4 2.1 4.1.4.5 1.5 2.1 1.9 3.3 1 .2 1.4 1.6 2 2.8 1.4.2 1.5 1.7 2.1 2.9 1.4.6 1.2 2.1 1.2 2.7.1 1.6.5 2.7-1.3 1.4-2.1Z"
				fill="var(--season-snow-cap)"
				stroke="var(--season-snow-shade)"
				strokeWidth=".7"
			/>
		</svg>
	);
}
