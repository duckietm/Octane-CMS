import { sql } from 'kysely';
import { CURRENCY_ICONS } from '#lib/battlePass.ts';
import { db } from './database';
import { settings } from './settings';

/**
 * A picture as it stands in the database, as an address the page can show. An address or a path from the root stays; the
 * rest would be looked up next to the page (/shop/...) and never be found: an upload named by its place in the storage
 * ("shop/x.png", as Laravel keeps them), a path without its first slash, or just the name of a ready-made shop banner.
 */
export const pictureUrl = (raw: string | null | undefined): string | null => {
	const value = (raw ?? '').trim().replaceAll('\\', '/').replaceAll(' ', '%20');
	if (!value) return null;
	if (/^(https?:\/\/|\/)/i.test(value)) return value;
	if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
	const path = value.replace(/^(\.\/)+/, '').replace(/^public\//, '');
	if (/^offer_[A-Za-z0-9_]+(\.png)?$/.test(path)) return `/images/shop/${path.replace(/\.png$/, '')}.png`;
	return /^(storage|assets|images|themes|c_images)\//.test(path) ? `/${path}` : `/storage/${path}`;
};

/**
 * A furni's icon from the website setting furniture_icons_path: %name% is the furni without its colour number, or the
 * game client's own form (furni.asset.icon.url) with %libname% and %param%.
 */
export const furniIcon = (template: string, itemName: string): string | null => {
	if (!/%(lib)?name%/.test(template)) return null;
	const [, name, colour] = /^(.*?)(?:\*(\d+))?$/s.exec(itemName) ?? [];
	return template.replaceAll('%name%', encodeURIComponent(name)).replaceAll('%libname%', encodeURIComponent(name)).replaceAll('%param%', colour ? `_${colour}` : '');
};

/** What a thing (a reward, a shop item) looks like without a picture of its own: the currency, the badge or the furni. */
export const iconResolver = async (furniIds: number[]) => {
	const values = await settings();
	const badgesPath = (values.get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/');
	const furniIcons = values.get('furniture_icons_path') ?? '';
	const names = new Map<number, string>();
	if (furniIds.length && furniIcons) {
		const found = await sql<{ id: number; item_name: string }>`SELECT id, item_name FROM items_base WHERE id IN (${sql.join(furniIds)})`
			.execute(db())
			.then((result) => result.rows)
			.catch(() => []);
		for (const item of found) names.set(Number(item.id), item.item_name);
	}
	return {
		currency: (name: string): string | null => CURRENCY_ICONS[name] ?? null,
		badge: (code: string | null | undefined): string | null => (code && /^[A-Za-z0-9_-]+$/.test(code) ? `${badgesPath}${code}.gif` : null),
		furni: (id: number): string | null => (names.has(id) ? furniIcon(furniIcons, names.get(id)!) : null)
	};
};
