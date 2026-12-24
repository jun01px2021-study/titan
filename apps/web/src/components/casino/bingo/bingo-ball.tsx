import { bingoLetter } from "@hype/contracts/bingo-rules";
import { cn } from "@hype/ui/lib/utils";

import "./bingo.css";

/** A number as its ball, in the colour of its letter. */
export function BingoBall({
	className,
	number,
	size = "sm",
}: {
	className?: string;
	number: number;
	size?: "lg" | "sm";
}) {
	const letter = bingoLetter(number);
	return (
		<span
			className={cn("bingo-ball", className)}
			data-letter={letter}
			data-size={size}
		>
			<span className="bingo-ball-face">
				<span className="bingo-ball-letter">{letter}</span>{" "}
				<span className="bingo-ball-number">{number}</span>
			</span>
		</span>
	);
}
