<script lang="ts">
	import Pagination from '../components/Pagination.svelte';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PhotosData } from '#lib/theme.ts';

	/** habbo-origins' photos: the camera pictures as white-framed prints with the photographer; a click enlarges one. */
	let { data }: { data: PhotosData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let open = $state<string | null>(null);
</script>

<svelte:head><title>{t('Photos')} - {data.site.hotelName}</title></svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (open = null)} />

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Photos')}</h1>
	<p class="ho-lead">{t('Have a look at some of the great moments captured by users around the hotel.')}</p>
	{#if data.photos.length === 0}
		<p class="ho-shop-empty">{t('There is currently no photos')}</p>
	{:else}
		<ul class="ho-photos">
			{#each data.photos as photo (photo.id)}
				<li>
					<figure class="ho-photo">
						<button type="button" onclick={() => (open = photo.url)} aria-label={t('Open photo')}>
							<img src={photo.url} alt="" loading="lazy" />
						</button>
						<figcaption>
							<a href={`/home/${encodeURIComponent(photo.author?.username ?? '')}`}>{photo.author?.username ?? '?'}</a>
							<time>{formatDay(new Date(photo.takenAt * 1000), data.locale)}</time>
						</figcaption>
					</figure>
				</li>
			{/each}
		</ul>
	{/if}
	<Pagination page={data.page} pages={data.pages} />
</div>

{#if open}
	<button type="button" class="ho-lightbox" onclick={() => (open = null)} aria-label={t('Close')}>
		<img src={open} alt="" />
	</button>
{/if}
