import { describe, expect, it } from 'vitest';
import {
	DAY_NIGHT_ART_HEIGHT,
	DAY_NIGHT_ART_WIDTH,
	DAY_NIGHT_FIREFLIES,
	DAY_NIGHT_FOCUS,
	DAY_NIGHT_GHOST_CELL,
	DAY_NIGHT_GHOST_COUNT,
	DAY_NIGHT_MOMENTS,
	DAY_NIGHT_ROOMS,
	DAY_NIGHT_STARS,
	getDayNightAmbience,
	getDayNightAssetUrl,
	getDayNightDetailScale,
	getDayNightFit,
	getDayNightGhostCell,
	getDayNightMomentSlot,
	getDayNightRoomTarget,
	getDayNightSceneOfSlot,
	getDayNightSlot,
	getDayNightTapAreas,
	getMsUntilNextDayNightSlot,
	isDayNightMoment,
	pickDayNightGhost,
} from './dayNight';

/** The Octane client's tests of its day and night hotel view (duckietm/Octane src/api/hotel-view/*.test.ts). */

const at = (hour: number, minute = 0, second = 0, ms = 0) => new Date(2026, 5, 1, hour, minute, second, ms);
const sceneAt = (hour: number, minute = 0) => getDayNightSceneOfSlot(getDayNightSlot(at(hour, minute)));

describe('getDayNightSlot', () => {
	it('counts the half hours of the day', () => {
		expect(getDayNightSlot(at(0))).toBe(0);
		expect(getDayNightSlot(at(0, 29))).toBe(0);
		expect(getDayNightSlot(at(0, 30))).toBe(1);
		expect(getDayNightSlot(at(23, 59))).toBe(47);
	});
});

describe('getMsUntilNextDayNightSlot', () => {
	it('is the time left in the running half hour', () => {
		expect(getMsUntilNextDayNightSlot(at(8, 0))).toBe(30 * 60 * 1000);
		expect(getMsUntilNextDayNightSlot(at(8, 29, 59, 500))).toBe(500);
		expect(getMsUntilNextDayNightSlot(at(8, 45))).toBe(15 * 60 * 1000);
	});
});

describe('getDayNightSceneOfSlot', () => {
	it('shows the lit night hotel with its open door at night', () => {
		const scene = sceneAt(3);

		expect(scene.look).toBe('night');
		expect(scene.behind[0].image).toBe('stretch/stretch_night.png');
		expect(scene.hotel.image).toBe('common/night/hotelview-night.png');
		expect(scene.doors.map((door) => door.image)).toEqual(['common/night/night-door.gif']);
	});

	it('adds the guests at the door in the evening', () => {
		expect(sceneAt(21).doors).toHaveLength(2);
		expect(sceneAt(23, 59).look).toBe('night');
	});

	it('shows the plain day hotel between sunrise and sunset', () => {
		const scene = sceneAt(13);

		expect(scene.look).toBe('day');
		expect(scene.behind.map((layer) => layer.image)).toEqual(['stretch/stretch_blue.png', 'hours/back/ee.png']);
		expect(scene.tints).toEqual([]);
		expect(scene.doors).toEqual([]);
		expect(sceneAt(10, 30)).toBe(scene);
		expect(sceneAt(15, 59)).toBe(scene);
	});

	it('gives every half hour of sunrise and sunset a look of its own', () => {
		const twilight = [12, 13, 14, 15, 16, 17, 18, 19, 20, 32, 33, 34, 35, 36, 37, 38, 39].map(getDayNightSceneOfSlot);

		expect(new Set(twilight).size).toBe(twilight.length);
		expect(sceneAt(6).look).toBe('night');
		expect(sceneAt(6, 30).look).toBe('day');
		expect(sceneAt(19, 30).look).toBe('day');
		expect(sceneAt(20).look).toBe('night');
	});

	it('moves through the six sunset skies in order', () => {
		expect([32, 33, 34, 35, 36, 37].map((slot) => getDayNightSceneOfSlot(slot).behind[0].image)).toEqual(
			[1, 2, 3, 4, 5, 6].map((step) => `stretch/stretch_blue_af_${step}.png`)
		);
	});

	it('covers the hotel exactly with every tint, on every half hour', () => {
		for (let slot = 0; slot < 48; slot++) {
			const scene = getDayNightSceneOfSlot(slot);

			for (const layer of [scene.hotel, ...scene.tints]) {
				expect([layer.x, layer.y, layer.width, layer.height]).toEqual([0, 0, DAY_NIGHT_ART_WIDTH, DAY_NIGHT_ART_HEIGHT]);
			}

			// The sky is the bottom picture and is drawn as it is.
			expect(scene.behind[0].image.startsWith('stretch/')).toBe(true);
			expect(scene.behind[0].blend).toBe('normal');
		}
	});
});

describe('rooms', () => {
	it('stand inside the hotel artwork', () => {
		for (const room of DAY_NIGHT_ROOMS) {
			expect(room.x).toBeGreaterThanOrEqual(0);
			expect(room.x + room.width).toBeLessThanOrEqual(DAY_NIGHT_ART_WIDTH);
			expect(room.y + room.height).toBeLessThanOrEqual(DAY_NIGHT_ART_HEIGHT);
		}
	});

	it('open the configured room only', () => {
		expect(getDayNightRoomTarget({ pool: 12 }, 'pool')).toBe(12);
		expect(getDayNightRoomTarget({ pool: '34' }, 'pool')).toBe(34);
		expect(getDayNightRoomTarget({ pool: 12 }, 'lobby')).toBe(0);
		expect(getDayNightRoomTarget({ pool: -1 }, 'pool')).toBe(0);
		expect(getDayNightRoomTarget({ pool: 'abc' }, 'pool')).toBe(0);
		expect(getDayNightRoomTarget(null, 'pool')).toBe(0);
	});
});

describe('getDayNightAssetUrl', () => {
	it('joins folder and picture with one slash', () => {
		expect(getDayNightAssetUrl('https://cdn.example/hv', 'stretch/a.png')).toBe('https://cdn.example/hv/stretch/a.png');
		expect(getDayNightAssetUrl('https://cdn.example/hv//', 'stretch/a.png')).toBe('https://cdn.example/hv/stretch/a.png');
	});
});

describe('getDayNightFit', () => {
	it('shows the whole hotel in a phone-sized box, centred and standing on its bottom', () => {
		const fit = getDayNightFit(390, 300);

		expect(fit.scale).toBeCloseTo(390 / DAY_NIGHT_FOCUS.width);
		// The middle of the focus area lands in the middle of the box, its bottom on the bottom of the box.
		expect(fit.x + (DAY_NIGHT_FOCUS.x + DAY_NIGHT_FOCUS.width / 2) * fit.scale).toBeCloseTo(195);
		expect(fit.y + (DAY_NIGHT_FOCUS.y + DAY_NIGHT_FOCUS.height) * fit.scale).toBeCloseTo(300);
	});

	it('is limited by the height in a wide, low box', () => {
		expect(getDayNightFit(900, 300).scale).toBeCloseTo(300 / DAY_NIGHT_FOCUS.height);
	});

	it('never enlarges the artwork and survives an empty box', () => {
		expect(getDayNightFit(4000, 3000).scale).toBe(1);
		expect(getDayNightFit(0, 0)).toEqual({ scale: 1, x: 0, y: 0 });
	});
});

describe('getDayNightTapAreas', () => {
	it('keeps a room its own box at full size', () => {
		const lobby = getDayNightTapAreas(1).find((area) => area.id === 'lobby');

		expect(lobby).toEqual({ id: 'lobby', x: 1464, y: 636, width: 73, height: 65 });
	});

	it('grows a small room around its middle to a finger on screen', () => {
		const scale = 0.25;
		const lobby = getDayNightTapAreas(scale).find((area) => area.id === 'lobby')!;

		expect(lobby.width * scale).toBeCloseTo(44);
		expect(lobby.height * scale).toBeCloseTo(44);
		expect(lobby.x + lobby.width / 2).toBeCloseTo(1464 + 73 / 2);
		expect(lobby.y + lobby.height / 2).toBeCloseTo(636 + 65 / 2);
	});

	it('lists every room, the largest first so small rooms lie on top', () => {
		const areas = getDayNightTapAreas(0.28);
		const sizes = areas.map((area) => area.width * area.height);

		expect(areas).toHaveLength(DAY_NIGHT_ROOMS.length);
		expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
		expect(areas[0].id).toBe('picnic');
	});
});

describe('picked times of day', () => {
	it('each stand for a scene of their own', () => {
		const scenes = DAY_NIGHT_MOMENTS.map((moment) => getDayNightSceneOfSlot(getDayNightMomentSlot(moment)));

		expect(DAY_NIGHT_MOMENTS).toEqual(['sunrise', 'day', 'sunset', 'evening', 'night']);
		expect(new Set(scenes).size).toBe(5);
		expect(scenes.map((scene) => scene.look)).toEqual(['day', 'day', 'day', 'night', 'night']);
		// The evening has the guests at the door, the night only the door.
		expect(scenes[3].doors).toHaveLength(2);
		expect(scenes[4].doors).toHaveLength(1);
	});

	it('are told apart from anything else', () => {
		expect(isDayNightMoment('sunset')).toBe(true);
		expect(isDayNightMoment('noon')).toBe(false);
		expect(isDayNightMoment('toString')).toBe(false);
		expect(isDayNightMoment(null)).toBe(false);
	});
});

describe('getDayNightDetailScale', () => {
	it('makes up for a scaled-down scene, within limits', () => {
		expect(getDayNightDetailScale(1)).toBe(1);
		expect(getDayNightDetailScale(0.5)).toBe(2);
		expect(getDayNightDetailScale(0.28)).toBe(2.5);
		expect(getDayNightDetailScale(0)).toBe(1);
	});
});

describe('getDayNightAmbience', () => {
	it('fills the night with stars, shooting stars, a moon and fireflies', () => {
		for (const slot of [0, 5, 11, 40, 47]) {
			const ambience = getDayNightAmbience(slot);

			expect(ambience.stars).toBe(1);
			expect(ambience.shootingStars).toBe(true);
			expect(ambience.moon).not.toBeNull();
			expect(ambience.ghost).toBe(slot <= 11);
			expect(ambience.sun).toBeNull();
			expect(ambience.fireflies).toBe(true);
		}
	});

	it('has only the sun by day', () => {
		for (let slot = 20; slot <= 31; slot++) {
			const ambience = getDayNightAmbience(slot);

			expect(ambience.stars).toBe(0);
			expect(ambience.moon).toBeNull();
			expect(ambience.ghost).toBe(false);
			expect(ambience.fireflies).toBe(false);
			expect(ambience.sun?.tone).toBe('day');
		}
	});

	it('lets the sun climb through the sunrise and sink through the sunset', () => {
		const heights = (slots: number[]) => slots.map((slot) => getDayNightAmbience(slot).sun!.y);
		const rising = heights([13, 14, 15, 16, 17, 18, 19]);
		const sinking = heights([32, 33, 34, 35, 36, 37]);

		expect([...rising].sort((a, b) => b - a)).toEqual(rising);
		expect([...sinking].sort((a, b) => a - b)).toEqual(sinking);
		expect(getDayNightAmbience(13).sun!.tone).toBe('sunrise');
		expect(getDayNightAmbience(37).sun!.tone).toBe('sunset');
		// Sunrise ends where the day begins, and the day ends where the sunset begins.
		expect(getDayNightAmbience(19).sun!.y).toBe(getDayNightAmbience(20).sun!.y);
		expect(getDayNightAmbience(31).sun!.y).toBe(getDayNightAmbience(32).sun!.y);
	});

	it('fades the stars in after sunset and out before sunrise', () => {
		const stars = (slot: number) => getDayNightAmbience(slot).stars;

		expect(stars(37)).toBe(0);
		expect(stars(38)).toBeGreaterThan(0);
		expect(stars(39)).toBeGreaterThan(stars(38));
		expect(stars(12)).toBeGreaterThan(stars(13));
		expect(stars(13)).toBeGreaterThan(stars(14));
		expect(stars(15)).toBe(0);
		expect(getDayNightAmbience(39).shootingStars).toBe(false);
	});
});

describe('stars and fireflies', () => {
	it('are the same on every visit', () => {
		expect(DAY_NIGHT_STARS).toHaveLength(420);
		expect(DAY_NIGHT_STARS[0]).toEqual(DAY_NIGHT_STARS[0]);
		expect(DAY_NIGHT_STARS.every((star) => star.x >= 0 && star.x <= 3000 && star.y >= -950 && star.y <= 550)).toBe(true);
		expect(new Set(DAY_NIGHT_STARS.map((star) => star.group)).size).toBe(3);
	});

	it('keep the fireflies inside the hotel artwork', () => {
		expect(DAY_NIGHT_FIREFLIES).toHaveLength(19);
		expect(DAY_NIGHT_FIREFLIES.every((fly) => fly.x > 900 && fly.x < 2100 && fly.y > 400 && fly.y < 920)).toBe(true);
	});
});

describe('the ghosts of the day and night hotel', () => {
	it('finds each ghost in its cell of the sheet, numbered left to right, top to bottom', () => {
		expect(getDayNightGhostCell(0)).toEqual({ x: 0, y: 0, mirrored: false });
		expect(getDayNightGhostCell(3)).toEqual({ x: 3 * DAY_NIGHT_GHOST_CELL, y: 0, mirrored: false });
		expect(getDayNightGhostCell(5)).toEqual({ x: DAY_NIGHT_GHOST_CELL, y: DAY_NIGHT_GHOST_CELL, mirrored: false });
		expect(getDayNightGhostCell(15)).toEqual({ x: 3 * DAY_NIGHT_GHOST_CELL, y: 3 * DAY_NIGHT_GHOST_CELL, mirrored: false });
		expect(getDayNightGhostCell(16)).toEqual(getDayNightGhostCell(0));
	});

	it('mirrors only ghost number 9, the one that looks right', () => {
		const mirrored = Array.from({ length: DAY_NIGHT_GHOST_COUNT }, (_, index) => index).filter((index) => getDayNightGhostCell(index).mirrored);

		expect(mirrored).toEqual([8]);
		expect(getDayNightGhostCell(8)).toEqual({ x: 0, y: 2 * DAY_NIGHT_GHOST_CELL, mirrored: true });
	});

	it('picks every ghost now and then, and never the same one twice in a row', () => {
		const first = new Set(Array.from({ length: 100 }, (_, step) => pickDayNightGhost(() => step / 100)));

		expect(first.size).toBe(DAY_NIGHT_GHOST_COUNT);
		expect(pickDayNightGhost(() => 0.9999)).toBe(DAY_NIGHT_GHOST_COUNT - 1);

		for (let previous = 0; previous < DAY_NIGHT_GHOST_COUNT; previous++) {
			const next = new Set(Array.from({ length: 100 }, (_, step) => pickDayNightGhost(() => step / 100, previous)));

			expect(next.has(previous)).toBe(false);
			expect(next.size).toBe(DAY_NIGHT_GHOST_COUNT - 1);
		}
	});
});
