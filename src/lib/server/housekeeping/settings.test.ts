import { describe, expect, it } from 'vitest';
import { OWNER_SETTINGS, validateSetting } from './settings';

describe('housekeeping setting checks', () => {
	it('keeps flags and numbers in shape', () => {
		expect(validateSetting('maintenance_enabled', '1')).toBeNull();
		expect(validateSetting('maintenance_enabled', 'yes')).not.toBeNull();
		expect(validateSetting('max_accounts_per_ip', '3')).toBeNull();
		expect(validateSetting('max_accounts_per_ip', '-1')).not.toBeNull();
	});

	it('takes whole amounts a new player can start with, from the owner only', () => {
		for (const key of ['start_credits', 'start_duckets', 'start_diamonds']) {
			expect(validateSetting(key, '0')).toBeNull();
			expect(validateSetting(key, '2500')).toBeNull();
			for (const bad of ['', '-5', '1.5', 'ten', '99999999999']) expect(validateSetting(key, bad), `${key} ${bad}`).not.toBeNull();
			expect(OWNER_SETTINGS.has(key)).toBe(true);
		}
	});

	it('takes a publisher ID of Google AdSense, from the owner only', () => {
		for (const good of ['', 'pub-1234567890123456', 'ca-pub-1234567890123456']) expect(validateSetting('google_adsense_publisher_id', good)).toBeNull();
		for (const bad of ['pub-12', 'https://google.com', 'pub-1234567890123456, RESELLER']) expect(validateSetting('google_adsense_publisher_id', bad)).not.toBeNull();
		expect(OWNER_SETTINGS.has('google_adsense_publisher_id')).toBe(true);
	});

	it('refuses values that would send tickets or RCON somewhere unsafe', () => {
		expect(validateSetting('nitro_path', '/client/nitro')).toBeNull();
		expect(validateSetting('nitro_path', 'https://evil.example/client')).not.toBeNull();
		expect(validateSetting('rcon_port', '70000')).not.toBeNull();
		expect(validateSetting('rcon_ip', '127.0.0.1; rm')).not.toBeNull();
		expect(validateSetting('cms_logo', 'javascript:alert(1)')).not.toBeNull();
		expect(validateSetting('cms_logo', 'x") ; background:url(evil')).not.toBeNull();
	});
});
