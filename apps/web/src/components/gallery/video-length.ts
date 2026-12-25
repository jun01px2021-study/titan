/** The length of a video as a player writes it: "0:42", "12:05", "1:02:09". */
export function videoLength(seconds: number): string {
	const whole = Math.max(0, Math.round(seconds));
	const hours = Math.floor(whole / 3600);
	const minutes = Math.floor(whole / 60) % 60;
	const two = (n: number) => String(n).padStart(2, "0");
	const end = two(whole % 60);
	return hours > 0 ? `${hours}:${two(minutes)}:${end}` : `${minutes}:${end}`;
}
