import sanitizeHtml from 'sanitize-html';

/**
 * Article bodies and other staff-written HTML, cleaned once more before they are shown: formatting, links,
 * images, tables and embedded videos from YouTube are kept; scripts, event handlers, styles that position
 * things and every other tag or attribute are dropped.
 */
export const cleanHtml = (html: string): string =>
	sanitizeHtml(html, {
		allowedTags: [
			'p', 'br', 'hr', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'sub', 'sup', 'small', 'mark', 'span', 'div',
			'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'ul', 'ol', 'li', 'a', 'img', 'figure',
			'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'iframe'
		],
		allowedAttributes: {
			a: ['href', 'title', 'target', 'rel'],
			img: ['src', 'alt', 'title', 'width', 'height'],
			iframe: ['src', 'width', 'height', 'allowfullscreen', 'title'],
			td: ['colspan', 'rowspan'],
			th: ['colspan', 'rowspan'],
			// No class: with it, staff text could borrow any look of the site (a fake login box, a full-page cover).
			'*': ['style']
		},
		allowedStyles: {
			'*': {
				color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s,.%]+\)$/i, /^[a-z]+$/i],
				'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s,.%]+\)$/i, /^[a-z]+$/i],
				'text-align': [/^(left|right|center|justify)$/],
				'font-weight': [/^(bold|normal|\d{3})$/],
				'font-style': [/^(italic|normal)$/],
				'text-decoration': [/^[a-z -]+$/]
			}
		},
		allowedSchemes: ['http', 'https', 'mailto'],
		allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
		transformTags: {
			a: (tagName, attribs) => ({ tagName, attribs: { ...attribs, rel: 'noopener noreferrer nofollow' } })
		}
	});
