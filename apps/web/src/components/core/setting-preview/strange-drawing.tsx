import { type DrawingProps, GameScreen, Part, Word } from "./shapes";

/** The rank, the kills and the next rank of the strange weapon in hand. */
export function StrangeHud({ on }: DrawingProps) {
	return (
		<GameScreen>
			<Part h={36} on={on} w={58} x={4} y={18}>
				<Word className="fill-brand-text" x={9} y={28}>
					Strange
				</Word>
				<Word x={9} y={39}>
					Kills: 7
				</Word>
				<Word x={9} y={50}>
					3 left
				</Word>
			</Part>
		</GameScreen>
	);
}
