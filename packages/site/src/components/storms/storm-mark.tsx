/** The Overcharge Storm's cloud with a bolt, in the text colour. */
export function StormMark({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			className={className}
			fill="currentColor"
			viewBox="0 0 32 32"
			xmlns="http://www.w3.org/2000/svg"
		>
			<path
				d="M8.2 19.5a6.2 6.2 0 0 1-.5-12.4 8.3 8.3 0 0 1 15.9 1.2 5.7 5.7 0 0 1 .6 11.2z"
				opacity=".45"
			/>
			<path d="M17.6 11.5 10.9 21h4.3l-2 9.5 8.4-12h-4.5l2.3-7z" />
		</svg>
	);
}
