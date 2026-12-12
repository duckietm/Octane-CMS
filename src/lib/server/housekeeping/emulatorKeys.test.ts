import { describe, expect, it, vi } from 'vitest';

vi.mock('../database', () => ({ db: () => ({}) }));

import { isOwnerOnlyEmulatorKey } from './hotel';

describe('emulator settings only the owner changes', () => {
	it('covers RCON, network, folders, addresses and secrets', () => {
		for (const key of [
			'rcon.host', 'rcon.port', 'rcon.allowed', 'game.host', 'game.port', 'ws.nitro.ip.header', 'websockets.whitelist',
			'imager.location.output.badges', 'imager.url.youtube', 'camera.url', 'hotel.player.avatar.path', 'db.password',
			'encryption.enabled', 'debug.show.packets', 'runtime.threads', 'hotel.url', 'crypto.rsa.n'
		]) expect(isOwnerOnlyEmulatorKey(key), key).toBe(true);
	});

	it('covers the currency the hotel hands out by itself', () => {
		for (const key of ['hotel.auto.credits.amount', 'hotel.auto.pixels.amount', 'hotel.auto.points.amount', 'hotel.auto.credits.interval', 'hotel.users.start.credits', 'credits.start', 'hotel.credits.start'])
			expect(isOwnerOnlyEmulatorKey(key), key).toBe(true);
	});

	it('leaves the ordinary hotel settings to the emulator staff', () => {
		for (const key of ['hotel.name', 'hotel.wired.furni.selection.count', 'hotel.trading.enabled', 'hotel.max.bots.room', 'hotel.navigator.popular.amount', 'hotel.catalog.recycler.enabled', 'pathfinder.step.diagonal'])
			expect(isOwnerOnlyEmulatorKey(key), key).toBe(false);
	});
});
