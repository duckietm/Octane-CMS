import { expect, it } from 'vitest';
import { SEASON_COMMENTS } from './seasons';

// website_settings.comment is VARCHAR(255): a longer note made switching the Christmas scene off a 500 error.
it('keeps the note of every season switch short enough for the database', () => {
	for (const [part, comment] of Object.entries(SEASON_COMMENTS)) expect(comment.length, part).toBeLessThanOrEqual(255);
});
