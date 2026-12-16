/**
 * Server configuration from the environment (adapter-node reads .env when started with `node --env-file`). Read
 * lazily so tests and the build never need a database.
 */
const read = (name: string, fallback = ''): string => {
	const value = process.env[name];
	return value === undefined || value === '' ? fallback : value;
};

const number = (name: string, fallback: number): number => {
	const value = Number(read(name));
	return Number.isFinite(value) && read(name) !== '' ? value : fallback;
};

export const env = {
	get dbHost() { return read('DB_HOST', '127.0.0.1'); },
	get dbPort() { return number('DB_PORT', 3306); },
	get dbDatabase() { return read('DB_DATABASE', 'hotel'); },
	get dbUsername() { return read('DB_USERNAME', 'root'); },
	get dbPassword() { return read('DB_PASSWORD'); },
	get appKey() { return read('APP_KEY'); },
	get assetsDir() { return read('ASSETS_DIR'); },
	get storageDir() { return read('STORAGE_DIR', 'storage'); },
	get publicDir() { return read('PUBLIC_DIR'); },
	/** The hotel's badge image folder on this machine (the folder the badges_path setting serves); empty = no badge drawer. */
	get drawnBadgesDir() { return read('DRAWN_BADGES_DIR'); },
	/** The folder room ad images are kept in on this machine (the folder the ads_picture_path setting serves); empty = no ad uploads. */
	get roomAdsDir() { return read('ROOM_ADS_DIR'); },
	/** The client's ExternalTexts.json; drawn badges' names are written into it when published (optional). */
	get externalTextsFile() { return read('NITRO_EXTERNAL_TEXTS_FILE'); },
	/** Avatar imager: FigureData.json, FigureMap.json and (optional) HabboAvatarActions.json, each a file on this machine or an http(s) URL. */
	get avatarFigureData() { return read('AVATAR_FIGUREDATA'); },
	get avatarFigureMap() { return read('AVATAR_FIGUREMAP'); },
	get avatarActions() { return read('AVATAR_ACTIONS'); },
	/** Avatar imager: the folder holding the clothes' .hab files, or a URL with %libname% (the client's avatar.asset.url). */
	get avatarClothes() { return read('AVATAR_CLOTHES'); },
	/** Avatar imager effects: the client's effectmap.json (file or URL), and the folder or URL (%libname%) of the effects' .hab files (the client's avatar.asset.effect.url; default: AVATAR_CLOTHES). */
	get avatarEffectMap() { return read('AVATAR_EFFECTMAP'); },
	get avatarEffects() { return read('AVATAR_EFFECTS') || read('AVATAR_CLOTHES'); },
	/** Memory for figure libraries the imager keeps loaded, in MB. */
	/** Worker threads that draw avatars (0: draw on the main thread). */
	get avatarWorkers() { return Math.min(16, Math.max(0, Math.trunc(number('AVATAR_WORKERS', 2)))); },
	get avatarLibraryCacheMb() { return Math.max(16, number('AVATAR_LIBRARY_CACHE_MB', 256)); },
	/** Rendered avatars kept on disk (STORAGE_DIR/avatars) before the oldest are removed. */
	get avatarCacheFiles() { return Math.max(100, number('AVATAR_CACHE_FILES', 50000)); },
	/** New (not yet cached) avatars one visitor may have drawn per minute. */
	get avatarRendersPerMinute() { return Math.max(1, number('AVATAR_RENDERS_PER_MINUTE', 60)); },
	/** New avatars drawn per minute for all visitors together, so many addresses together cannot keep the CPU busy. */
	get avatarRendersGlobalPerMinute() { return Math.max(1, number('AVATAR_RENDERS_GLOBAL_PER_MINUTE', 900)); },
	get avatarCacheMegabytes() { return Math.max(16, number('AVATAR_CACHE_MB', 2048)); },
	get defaultLocale() { return read('APP_LOCALE', 'en'); },
	get rconSecret() { return read('RCON_SECRET').trim(); },
	get rconConnectTimeout() { return Math.max(0.1, number('RCON_CONNECT_TIMEOUT', 1)); },
	get rconReadTimeout() { return Math.max(0.1, number('RCON_READ_TIMEOUT', 2)); },
	get origin() { return read('ORIGIN', 'http://localhost:3000').replace(/\/+$/, ''); },
	get mailHost() { return read('MAIL_HOST'); },
	get mailPort() { return number('MAIL_PORT', 587); },
	get mailUsername() { return read('MAIL_USERNAME'); },
	get mailPassword() { return read('MAIL_PASSWORD'); },
	get mailEncryption() { return read('MAIL_ENCRYPTION').toLowerCase(); },
	get mailFromAddress() { return read('MAIL_FROM_ADDRESS', 'hello@example.com'); },
	get mailFromName() { return read('MAIL_FROM_NAME', 'Hotel'); },
	get passwordResetMinutes() { return Math.max(1, number('PASSWORD_RESET_TOKEN_TIME', 15)); },
	/** How long a game login ticket (SSO) works when it is not used, in minutes (1 to 60). */
	get ssoTicketMinutes() { return Math.min(60, Math.max(1, number('SSO_TICKET_MINUTES', 5))); },
	// Captcha keys: only read once, by migration 47, to copy old .env keys into the housekeeping.
	get turnstileSiteKey() { return read('TURNSTILE_SITE_KEY'); },
	get turnstileSecretKey() { return read('TURNSTILE_SECRET_KEY'); },
	get recaptchaSiteKey() { return read('GOOGLE_RECAPTCHA_SITE_KEY'); },
	get recaptchaSecretKey() { return read('GOOGLE_RECAPTCHA_SECRET_KEY'); },
	get nitroAllowedOrigins() { return read('NITRO_ALLOWED_ORIGINS').split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean); },
	get paymentsEnabled() { return ['1', 'true', 'on', 'yes'].includes(read('PLAYER_PAYMENTS_ENABLED').toLowerCase()); },
	get paymentsMin() { return Math.max(1, number('PLAYER_PAYMENTS_MIN', 1)); },
	get paymentsMax() { return number('PLAYER_PAYMENTS_MAX', 100000); },
	get paymentsDailyLimit() { return Math.max(0, number('PLAYER_PAYMENTS_DAILY_LIMIT', 500000)); },
	get paymentsPerMinute() { return Math.max(1, number('PLAYER_PAYMENTS_PER_MINUTE', 5)); },
	get paymentsMinRank() { return Math.max(0, number('PLAYER_PAYMENTS_MIN_RANK', 0)); },
	get paymentsMinAccountAgeHours() { return Math.max(0, number('PLAYER_PAYMENTS_MIN_ACCOUNT_AGE_HOURS', 0)); },
	get paymentsNotifyRecipient() { return !['0', 'false', 'off', 'no'].includes(read('PLAYER_PAYMENTS_NOTIFY_RECIPIENT').toLowerCase()); },
	get paymentsDebitCommand() { return read('PLAYER_PAYMENTS_DEBIT_COMMAND', 'auto').toLowerCase(); },
	get paymentsCurrencies() { return read('PLAYER_PAYMENTS_CURRENCIES', 'credits,duckets,diamonds').split(',').map((code) => code.trim().toLowerCase()).filter(Boolean); },
	get shopCurrency() { return read('SHOP_CURRENCY', 'EUR').toUpperCase(); },
	get paypalMode() { return read('PAYPAL_MODE', 'sandbox').toLowerCase(); },
	get paypalSandboxClientId() { return read('PAYPAL_SANDBOX_CLIENT_ID'); },
	get paypalSandboxClientSecret() { return read('PAYPAL_SANDBOX_CLIENT_SECRET'); },
	get paypalLiveClientId() { return read('PAYPAL_LIVE_CLIENT_ID'); },
	get paypalLiveClientSecret() { return read('PAYPAL_LIVE_CLIENT_SECRET'); },
	get paypalWebhookId() { return read('PAYPAL_WEBHOOK_ID'); },
	get paypalMaxAmount() { return number('PAYPAL_MAX_AMOUNT', 250); },
	/** Only for tests against a local stand-in; empty = PayPal's own API for PAYPAL_MODE. */
	/** Stripe Checkout top-ups: test or live; a key of the other kind is refused. */
	get stripeMode() { return read('STRIPE_MODE', 'test').toLowerCase(); },
	get stripeSecretKey() { return read('STRIPE_SECRET_KEY'); },
	get stripeWebhookSecret() { return read('STRIPE_WEBHOOK_SECRET'); },
	/** A stand-in for api.stripe.com in local tests; ignored unless STRIPE_MODE=test. */
	get stripeApiUrl() { return read('STRIPE_API_URL').replace(/\/+$/, ''); },
	get paypalApiUrl() { return read('PAYPAL_API_URL').replace(/\/+$/, ''); },
	get production() { return process.env.NODE_ENV === 'production'; }
};
