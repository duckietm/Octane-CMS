<script lang="ts">
	import { enhance } from '$app/forms';
	import { page as current } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PhotosData } from '#lib/theme.ts';
	import { formatDate } from '../components/prime';
	import { pageHref, profileHref } from '../components/community-1';

	/**
	 * Community photos (community/photos.blade.php with the x-photo card): the photos players published from the camera,
	 * newest first, with the player who took them. The CMS adds likes; the picture opens large (Prime: Fancybox).
	 */
	let { data }: { data: PhotosData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const href = (target: number) => pageHref(current.url, target);
	const day = (seconds: number) => formatDate(data.locale, seconds);

	type Photo = PhotosData['photos'][number];
	const likersTitle = (photo: Photo) => (photo.likers.length ? photo.likers.join(', ') + (photo.likes > photo.likers.length ? ` +${photo.likes - photo.likers.length}` : '') : undefined);

	let open = $state<Photo | null>(null);
	let busy = $state<number | null>(null);
</script>

<svelte:head><title>{t('Community photos')} - {hotel}</title></svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (open = null)} />

<div class="hp-unity-community-bg" aria-hidden="true"></div>
<main class="hp-photo-page hp-container hp-prime-page">
	<header class="hp-photo-hero">
		<div>
			<span class="hp-unity-kicker"><i></i> {t('Straight from the hotel')}</span>
			<h1>{t('Community photos')}</h1>
			<p>{t('Discover the newest moments, rooms and encounters of the :hotel community.', { hotel })}</p>
		</div>
		{#if !data.user}
			<a class="hp-unity-button hp-unity-button--ghost" href="/#login">{t('Log in to like photos')}</a>
		{/if}
	</header>

	<section class="hp-photo-grid" aria-label={t('Community photos')}>
		{#each data.photos as photo (photo.id)}
			<figure class="hp-photo-card">
				<button type="button" class="hp-photo-card__open" onclick={() => (open = photo)} aria-label={t('Open the photo of :name', { name: photo.author?.username ?? hotel })}>
					<span class="photo-overlay"></span>
					<img src={photo.url} width="256" height="256" loading="lazy" decoding="async" alt={t('Community photo by :name', { name: photo.author?.username ?? hotel })} />
				</button>
				{#if photo.author}
					<a class="hp-photo-card__author" href={profileHref(photo.author.username)}>
						<img src="/themes/prime-theme/images/dusk/author_camera_icon.png" alt="" />
						<small>{photo.author.username}</small>
					</a>
				{/if}
				<figcaption class="hp-photo-card__meta">
					<time>{day(photo.takenAt)}</time>
					{#if data.user}
						<form
							method="POST"
							action="?/like"
							use:enhance={() => {
								busy = photo.id;
								return async ({ update }) => {
									await update({ reset: false, invalidateAll: true });
									busy = null;
								};
							}}
						>
							<input type="hidden" name="photo_id" value={photo.id} />
							<button type="submit" class={['hp-photo-like', photo.liked && 'is-active']} disabled={busy === photo.id} aria-pressed={photo.liked} title={likersTitle(photo)}>
								<span aria-hidden="true">{photo.liked ? '♥' : '♡'}</span>
								{photo.likes}
								<span class="hp-sr-only">{t('Like')}</span>
							</button>
						</form>
					{:else}
						<span class="hp-photo-like" title={likersTitle(photo)}><span aria-hidden="true">♡</span> {photo.likes}</span>
					{/if}
				</figcaption>
			</figure>
		{:else}
			<div class="hp-photo-empty">
				<strong>{t('No public photos yet')}</strong>
				<p>{t('As soon as players share new moments, they appear here.')}</p>
			</div>
		{/each}
	</section>

	{#if data.pages > 1}
		<nav class="hp-photo-pagination" aria-label={t('Pages')}>
			{#if data.page > 1}<a href={href(data.page - 1)} rel="prev">← {t('Back')}</a>{:else}<span aria-disabled="true">← {t('Back')}</span>{/if}
			<strong>{t('Page :page of :pages', { page: data.page, pages: data.pages })}</strong>
			{#if data.page < data.pages}<a href={href(data.page + 1)} rel="next">{t('Next')} →</a>{:else}<span aria-disabled="true">{t('Next')} →</span>{/if}
		</nav>
	{/if}
</main>

{#if open}
	<div class="hp-photo-lightbox" role="dialog" aria-modal="true" aria-label={t('Photo')}>
		<button type="button" class="hp-photo-lightbox__shade" onclick={() => (open = null)} aria-label={t('Close')}></button>
		<figure>
			<img src={open.url} alt={t('Community photo by :name', { name: open.author?.username ?? hotel })} />
			<figcaption>{t('Photo by :name', { name: open.author?.username ?? hotel })} · {day(open.takenAt)}</figcaption>
		</figure>
		<button type="button" class="hp-photo-lightbox__close" onclick={() => (open = null)} aria-label={t('Close')}>×</button>
	</div>
{/if}

<style>
	/* Prime had no stylesheet for this page (its cards were Tailwind classes): the same look in the Prime colours. */
	.hp-photo-page {
		position: relative;
		z-index: 2;
		padding: 150px 0 120px;
		color: #f7fbf3;
	}

	.hp-photo-hero {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 24px;
		flex-wrap: wrap;
		padding: 34px 38px;
		margin-bottom: 26px;
		border-radius: 28px;
		border: 1px solid rgba(var(--prime-accent-rgb), 0.14);
		background: linear-gradient(180deg, rgba(14, 28, 17, 0.84), rgba(6, 14, 8, 0.88));
		box-shadow: 0 34px 105px rgba(0, 0, 0, 0.42), inset 0 1px rgba(255, 255, 255, 0.035);
	}

	.hp-photo-hero h1 {
		margin: 14px 0 10px;
		font-size: clamp(38px, 4.4vw, 64px);
		line-height: 0.95;
		letter-spacing: -0.06em;
		font-weight: 950;
	}

	.hp-photo-hero p {
		margin: 0;
		max-width: 620px;
		color: rgba(247, 251, 243, 0.66);
		font-size: 16px;
		line-height: 1.55;
		font-weight: 750;
	}

	.hp-photo-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 18px;
	}

	.hp-photo-card {
		position: relative;
		margin: 0;
		border-radius: 18px;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(10, 22, 13, 0.88);
		box-shadow: 0 18px 46px rgba(0, 0, 0, 0.3);
		transition: transform 0.22s ease, border-color 0.22s ease;
	}

	.hp-photo-card:hover {
		transform: translateY(-3px);
		border-color: rgba(var(--prime-accent-rgb), 0.28);
	}

	.hp-photo-card__open {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: #07100b;
		cursor: zoom-in;
	}

	.hp-photo-card__open img {
		display: block;
		width: 100%;
		height: 250px;
		object-fit: cover;
		object-position: center;
		image-rendering: pixelated;
	}

	.photo-overlay {
		position: absolute;
		inset: 0;
		z-index: 1;
		background: linear-gradient(0deg, rgba(0, 0, 0, 0.45), transparent 45%);
		pointer-events: none;
	}

	.hp-photo-card__author {
		position: absolute;
		right: 8px;
		top: 202px;
		z-index: 5;
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 8px;
		border-radius: 8px;
		background: rgba(0, 0, 0, 0.7);
		color: #fff;
		text-decoration: none;
		font-weight: 850;
	}

	.hp-photo-card__author:hover {
		color: var(--prime-accent-hover);
	}

	.hp-photo-card__meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 12px;
		color: rgba(247, 251, 243, 0.62);
		font-size: 12px;
		font-weight: 850;
	}

	.hp-photo-like {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 30px;
		padding: 0 11px;
		border-radius: 999px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.045);
		color: #f7fbf3;
		font: inherit;
		font-weight: 950;
	}

	button.hp-photo-like {
		cursor: pointer;
		transition: 0.18s ease;
	}

	button.hp-photo-like:hover,
	.hp-photo-like.is-active {
		border-color: rgba(var(--prime-accent-rgb), 0.28);
		background: rgba(var(--prime-accent-rgb), 0.12);
		color: var(--prime-accent-hover);
	}

	.hp-photo-empty {
		grid-column: 1 / -1;
		padding: 32px;
		border-radius: 20px;
		background: rgba(255, 255, 255, 0.04);
		border: 1px solid rgba(255, 255, 255, 0.075);
		color: rgba(247, 251, 243, 0.7);
		font-weight: 850;
	}

	.hp-photo-empty strong {
		display: block;
		color: #fff;
		font-size: 20px;
		margin-bottom: 4px;
	}

	.hp-photo-empty p {
		margin: 0;
	}

	.hp-photo-pagination {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-top: 28px;
		font-weight: 950;
	}

	.hp-photo-pagination a,
	.hp-photo-pagination span {
		height: 42px;
		display: inline-flex;
		align-items: center;
		padding: 0 16px;
		border-radius: 14px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.045);
		color: #f7fbf3;
		text-decoration: none;
	}

	.hp-photo-pagination span {
		opacity: 0.45;
	}

	.hp-photo-pagination strong {
		color: rgba(247, 251, 243, 0.62);
		font-size: 13px;
	}

	.hp-photo-lightbox {
		position: fixed;
		inset: 0;
		z-index: 2000;
		display: grid;
		place-items: center;
		padding: 24px;
	}

	.hp-photo-lightbox__shade {
		position: absolute;
		inset: 0;
		border: 0;
		background: rgba(2, 5, 3, 0.88);
		cursor: zoom-out;
	}

	.hp-photo-lightbox figure {
		position: relative;
		margin: 0;
		max-width: min(100%, 960px);
		text-align: center;
	}

	.hp-photo-lightbox img {
		max-width: 100%;
		max-height: calc(100vh - 120px);
		border-radius: 14px;
		image-rendering: pixelated;
		box-shadow: 0 30px 90px rgba(0, 0, 0, 0.6);
	}

	.hp-photo-lightbox figcaption {
		margin-top: 12px;
		color: #f7fbf3;
		font-weight: 850;
	}

	.hp-photo-lightbox__close {
		position: absolute;
		top: 18px;
		right: 18px;
		width: 42px;
		height: 42px;
		border: 1px solid rgba(255, 255, 255, 0.12);
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.08);
		color: #fff;
		font-size: 22px;
		font-weight: 950;
		cursor: pointer;
	}

	@media (max-width: 1100px) {
		.hp-photo-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (max-width: 820px) {
		.hp-photo-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 640px) {
		.hp-photo-page {
			padding-top: 112px;
		}

		.hp-photo-hero {
			padding: 24px;
		}

		.hp-photo-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
