/** Helpers the Prime community pages (news, article, photos, rooms, tags, fansites) share. */
import { articleImage } from './prime';

/** The hotel picture Prime shows for an article without its own image. */
export const NEWS_FALLBACK = '/themes/prime-theme/images/dusk/background_image.png';

/** The newsroom artwork of the news hero. */
export const NEWS_ARTWORK = '/themes/prime-theme/images/articles/lpromo_gen_staff_1.png';

/** The picture of a room without a thumbnail. */
export const ROOM_PLACEHOLDER = '/themes/prime-theme/images/profile/room_placeholder.png';

/** An article picture, or the hotel picture when it has none (the Blade $imageUrl). */
export const newsImage = (image: string | null | undefined): string => articleImage(image) || NEWS_FALLBACK;

/** A title written in capitals reads as a headline ("BIG NEWS" -> "Big News"), as the Blade $displayTitle did. */
export const displayTitle = (title: string | null | undefined): string => {
	const value = (title ?? '').trim();
	if (!value || value !== value.toLocaleUpperCase() || value === value.toLocaleLowerCase()) return value;
	return value.toLocaleLowerCase().replace(/(^|[\s\-_/])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toLocaleUpperCase());
};

/** Str::limit: cut a text to a length and end it with "...". */
export const limit = (text: string | null | undefined, length: number): string => {
	const value = text ?? '';
	return value.length > length ? `${value.slice(0, length).trimEnd()}...` : value;
};

/** The page numbers around the current one (Blade: current - 2 .. current + 2). */
export const pageWindow = (page: number, pages: number): number[] => {
	const start = Math.max(1, page - 2);
	const end = Math.min(pages, page + 2);
	return Array.from({ length: end - start + 1 }, (_, index) => start + index);
};

/** The address of another page of the current list, keeping its other query parameters. */
export const pageHref = (url: { href: string }, page: number): string => {
	const next = new URL(url.href);
	if (page <= 1) next.searchParams.delete('page');
	else next.searchParams.set('page', String(page));
	return `${next.pathname}${next.search}`;
};

export const profileHref = (username: string): string => `/home/${encodeURIComponent(username)}`;
export const articleHref = (slug: string): string => `/community/article/${encodeURIComponent(slug)}`;
