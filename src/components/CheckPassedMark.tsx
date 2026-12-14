"use client";

/**
 * The tick a passed check turns into (hooks/useCheckPassedHold.ts): the very
 * badge the selfie shows the moment its photo is taken (viewfinder/
 * CapturedTick), a 72px solid success circle with a white tick that pops in
 * (`captured-tick-badge`, styles/camera.css), so a passed document and a taken
 * selfie say "done" the same way (user, 2026-12-11). Reduced motion swaps the
 * pop for a short fade. A finished screen's success draws it at 88 (`size`),
 * so the passed check's tick runs straight into it (user, 2026-12-11). The screen around it announces the pass (its live
 * region is there before the tick, so a screen reader hears the change).
 */
export function CheckPassedMark({ size = 72 }: { size?: number } = {}) {
	return (
		<div
			data-check-passed=''
			aria-hidden
			className='captured-tick-badge flex shrink-0 items-center justify-center rounded-full bg-[var(--verification-success,#0DA211)]'
			style={{ width: size, height: size }}>
			<svg width={size / 2} height={size / 2} viewBox='0 0 24 24' aria-hidden='true'>
				<path d='M5 13l4 4L19 7' fill='none' stroke='#FFFFFF' strokeWidth={3} strokeLinecap='round' strokeLinejoin='round' />
			</svg>
		</div>
	);
}
