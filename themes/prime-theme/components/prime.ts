import { formatDate as sharedFormatDate } from '#lib/datetime.ts';
/** Small helpers the Prime pages share. */

/** An article picture: an address as it is, a stored file under /storage (as AtomCMS keeps them); '' for none. */
export const articleImage = (image: string | null | undefined): string => {
	const value = (image ?? '').trim();
	if (!value) return '';
	return /^(https?:\/\/|\/)/.test(value) ? value : `/storage/${value.replace(/^\/+/, '')}`;
};

/** A CSS background-image value for an address (quoted, so any address is safe in a style). */
export const backgroundImage = (url: string): string => (url ? `url(${JSON.stringify(url)})` : 'none');

export const formatNumber = (locale: string, value: number): string => new Intl.NumberFormat(locale).format(value);

/** A date as the page asks for it, in the hotel's date and time format (website settings date_format, time_format). */
export const formatDate = (locale: string, value: string | number | Date | null | undefined, options?: Intl.DateTimeFormatOptions): string => sharedFormatDate(value, locale, options);

/** "3 minutes ago", "yesterday", ... in the visitor's language. Seconds or milliseconds or a date string. */
export const timeAgo = (locale: string, value: string | number | Date | null | undefined): string => {
	if (value === null || value === undefined || value === '') return '';
	const date = value instanceof Date ? value : new Date(typeof value === 'number' && value < 1e11 ? value * 1000 : value);
	if (Number.isNaN(date.getTime())) return '';
	const seconds = Math.round((date.getTime() - Date.now()) / 1000);
	const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
	const steps: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
	for (const [unit, size] of steps) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
	return format.format(seconds, 'second');
};

/** Counts a number up from 0 when it appears (hubbo-prime.js data-count). */
export const countUp = (node: HTMLElement, target: number) => {
	if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const final = node.textContent ?? '';
	const locale = document.documentElement.lang || 'en';
	const start = performance.now();
	let frame = 0;
	const tick = (now: number) => {
		const progress = Math.min((now - start) / 900, 1);
		node.textContent = new Intl.NumberFormat(locale).format(Math.round(target * (1 - Math.pow(1 - progress, 3))));
		if (progress < 1) frame = requestAnimationFrame(tick);
		else node.textContent = final;
	};
	frame = requestAnimationFrame(tick);
	return { destroy: () => cancelAnimationFrame(frame) };
};
