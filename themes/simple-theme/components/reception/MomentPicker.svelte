<script lang="ts" module>
	import { isDayNightMoment, type DayNightMoment } from '#lib/dayNight.ts';

	/** Where the visitor's choice is kept on this device: the client's own key, so the site and the hotel share it. */
	const STORAGE_KEY = 'octane.hotelview.daynight.moment';

	/** The time of day picked on this device before; null: follow the clock. */
	export const storedMoment = (): DayNightMoment | null => {
		try {
			const value = window.localStorage.getItem(STORAGE_KEY);
			return isDayNightMoment(value) ? value : null;
		} catch {
			return null;
		}
	};

	const storeMoment = (moment: DayNightMoment | null) => {
		try {
			if (moment) window.localStorage.setItem(STORAGE_KEY, moment);
			else window.localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Storage is off (private window): the choice then lasts as long as the page.
		}
	};
</script>

<script lang="ts">
	import { DAY_NIGHT_MOMENTS } from '#lib/dayNight.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import T from './T.svelte';

	/**
	 * The client's time-of-day picker (HotelDayNightMomentPicker): a small glass capsule at the bottom right. "Auto"
	 * follows the clock, any other choice is shown until it is changed, also after a reload. `raised`: it stands above the
	 * X-Mas scene in the corner.
	 */
	let { moment = $bindable(null), raised = false }: { moment?: DayNightMoment | null; raised?: boolean } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const NAMES: Record<DayNightMoment, string> = { sunrise: 'Sunrise', day: 'Day', sunset: 'Sunset', evening: 'Evening', night: 'Night' };

	let open = $state(false);
	const current = $derived(moment ? t(NAMES[moment]) : t('Auto'));
	const pick = (value: DayNightMoment | null) => {
		moment = value;
		storeMoment(value);
	};
</script>

<div class={['octane-daynight-picker', open && 'is-open', raised && 'is-raised']}>
	{#if open}
		<div class="octane-daynight-picker-options" role="group" aria-label={t('Time of day')}>
			<button type="button" class="octane-daynight-picker-option" aria-pressed={moment === null} data-pressed={moment === null ? '' : undefined} onclick={() => pick(null)}
				><T text={t('Auto')} /></button
			>
			{#each DAY_NIGHT_MOMENTS as value (value)}
				<button
					type="button"
					class="octane-daynight-picker-option"
					data-moment={value}
					aria-pressed={moment === value}
					data-pressed={moment === value ? '' : undefined}
					onclick={() => pick(value)}><T text={t(NAMES[value])} /></button
				>
			{/each}
		</div>
	{/if}
	<button type="button" class="octane-daynight-picker-toggle" aria-expanded={open} aria-label="{t('Time of day')}: {current}" onclick={() => (open = !open)}>
		<!-- Half a sun over half a moon. -->
		<svg aria-hidden="true" class="octane-daynight-picker-icon" viewBox="0 0 20 20">
			<path d="M10 4a6 6 0 0 0 0 12z" fill="#ffd24a" />
			<path d="M10 4a6 6 0 0 1 0 12z" fill="#9fb4ff" />
			<path d="M10 1v2M3.6 3.6l1.4 1.4M1 10h2M3.6 16.4l1.4-1.4M10 17v2" stroke="#ffd24a" stroke-linecap="round" stroke-width="1.5" />
		</svg>
		<span class="octane-daynight-picker-current"><T text={current} /></span>
	</button>
</div>
