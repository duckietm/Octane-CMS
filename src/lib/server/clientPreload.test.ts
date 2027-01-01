import { describe, expect, it } from 'vitest';
import { chunksOf, hotelViewFrom, interpolate } from './clientPreload';
import { parseJsonc } from './jsonc';

describe('client preload', () => {
	it('lists the hashed chunks, the entry imports first, never the entry itself', () => {
		const manifest = {
			'_vendor-react-Ef56Gh78.js': { file: 'assets/vendor-react-Ef56Gh78.js' },
			'src/views/Catalog.tsx': { file: 'assets/Catalog-Mn34Op56.js', isDynamicEntry: true },
			'src/bootstrap.ts': { file: 'assets/app.js', isEntry: true, imports: ['_octane-renderer-Ab12Cd34.js', '_vendor-react-Ef56Gh78.js'], css: ['src/assets/app-Zz99Yy88.css'] },
			'_octane-renderer-Ab12Cd34.js': { file: 'assets/octane-renderer-Ab12Cd34.js', imports: ['_vendor-pixi-Ij90Kl12.js'] },
			'_vendor-pixi-Ij90Kl12.js': { file: 'assets/vendor-pixi-Ij90Kl12.js' },
			'src/assets/logo.png': { file: 'src/assets/logo-Qr12St34.png' }
		};

		expect(chunksOf(manifest)).toEqual(['assets/octane-renderer-Ab12Cd34.js', 'assets/vendor-pixi-Ij90Kl12.js', 'assets/vendor-react-Ef56Gh78.js', 'assets/Catalog-Mn34Op56.js']);
	});

	it('skips anything that is not a plain file of the build', () => {
		expect(chunksOf({ a: { file: '../../etc/passwd-abcdefgh.js' }, b: { file: 'https://evil.example/x-abcdefgh.js' }, c: { file: 42 } })).toEqual([]);
	});
});

describe('client configuration', () => {
	it('reads JSONC as the client does: comments and trailing commas, // inside strings kept', () => {
		expect(parseJsonc('{\n  // the hotel\n  "asset.url": "https://hotel.example/gamedata", /* note */\n  "list": [1, 2,],\n}')).toEqual({ 'asset.url': 'https://hotel.example/gamedata', list: [1, 2] });
	});

	it('fills in ${...} and %timestamp% as the renderer does', () => {
		const values = new Map<string, unknown>([
			['asset.url', 'https://hotel.example/assets'],
			['gamedata.url', '${asset.url}/gamedata']
		]);

		expect(interpolate('${gamedata.url}/config/FurnitureData.json?t=%timestamp%', values)).toBe('https://hotel.example/assets/gamedata/config/FurnitureData.json?t=1');

		values.set('gamedata.version', '2026-12 b');
		expect(interpolate('${gamedata.url}/config/FigureMap.json?t=%timestamp%', values)).toBe('https://hotel.example/assets/gamedata/config/FigureMap.json?t=2026-12%20b');
		// A key the hotel never set stays visible, so that address is skipped.
		expect(interpolate('${nothing.url}/x.json', values)).toBe('${nothing.url}/x.json');
	});

	it("finds the day and night hotel view's pictures as the client does", () => {
		const document = new URL('https://hotel.example/client/nitro/index.html');
		const values = (entries: Record<string, unknown>) => new Map<string, unknown>(Object.entries(entries));

		// The hotel's own folder, with its variables filled in; a trailing slash is left off.
		expect(hotelViewFrom(values({ 'asset.url': 'https://cdn.example/gamedata', 'hotelview.daynight.assets.url': '${asset.url}/hotelview-daynight/' }), document)).toEqual({
			assets: 'https://cdn.example/gamedata/hotelview-daynight',
			effects: true
		});
		// Not set: the client's default folder; effects follow hotelview.daynight.effects.enabled.
		expect(hotelViewFrom(values({ 'asset.url': '/gamedata', 'hotelview.daynight.effects.enabled': false }), document)).toEqual({
			assets: 'https://hotel.example/gamedata/hotelview',
			effects: false
		});
		// A variable the hotel did not set, or no http(s) address: nothing.
		expect(hotelViewFrom(values({}), document)).toBeNull();
		expect(hotelViewFrom(values({ 'hotelview.daynight.assets.url': 'javascript:alert(1)' }), document)).toBeNull();
	});
});
