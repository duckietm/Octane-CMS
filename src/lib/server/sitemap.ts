const escape = (text: string) => text.replace(/[<>&'"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** A sitemap of the site's own addresses (paths already encoded), each with the day it last changed when known. */
export const sitemapXml = (origin: string, pages: { path: string; changed?: Date | null }[]): string =>
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
		.map(({ path, changed }) => `<url><loc>${escape(origin + path)}</loc>${changed && !Number.isNaN(changed.getTime()) ? `<lastmod>${changed.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`)
		.join('\n')}\n</urlset>\n`;
