/** The banner of a post that is not on the blog yet; nothing without one. */
export function PostBanner({ src }: { src: string }) {
	return src ? (
		<div
			aria-hidden
			className="aspect-3/1 w-full rounded-lg bg-center bg-cover bg-muted"
			style={{ backgroundImage: `url(${JSON.stringify(src)})` }}
		/>
	) : null;
}
