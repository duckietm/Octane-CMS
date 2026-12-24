<script lang="ts">
	import { formatDate } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import LoginModal from '#theme/components/LoginModal.svelte';
	import Pager from '#theme/components/Pager.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PhotosData } from '#lib/theme.ts';

	/** The photos players published from the camera: picture, date and likes over it, the player who took it below. */
	let { data }: { data: PhotosData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	let login = $state(false);
	let busy = $state<number | null>(null);
	const day = (seconds: number) => formatDate(new Date(seconds * 1000), data.locale, { year: '2-digit', month: 'numeric', day: 'numeric' });
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&size=l&direction=2&head_direction=2&gesture=sml`;
	type Photo = { id: number; url: string; takenAt: number; author: { username: string; look: string } | null; likes: number; liked: boolean; likers: string[] };
	const photos = $derived(data.photos as Photo[]);
	const likersTitle = (photo: Photo) => (photo.likers.length ? photo.likers.join(', ') + (photo.likes > photo.likers.length ? ` +${photo.likes - photo.likers.length}` : '') : undefined);
</script>

<svelte:head><title>{t()('Photos from :hotel', { hotel })} - {hotel}</title></svelte:head>

<header class="hb-photos-head">
	<img src="/themes/habbo-template/photos-header.png" alt="" class="hb-photos-head-art" />
	<div>
		<h1 class="hb-condensed">{t()('Photos from :hotel', { hotel })}</h1>
		<p>{t()('Have a look at some of the great moments captured by players around the hotel.')}</p>
	</div>
</header>

<ul class="hb-photos">
	{#each photos as photo (photo.id)}
		<li class="hb-photo">
			<div class="hb-photo-image">
				<img src={photo.url} alt="" loading="lazy" />
				<div class="hb-photo-meta">
					<time>{day(photo.takenAt)}</time>
					{#if data.user}
						<form
							method="POST"
							action="?/like"
							{@attach enhance(() => {
								busy = photo.id;
								return async ({ update }) => {
									await update({ reset: false, invalidateAll: true });
									busy = null;
								};
							})}
						>
							<input type="hidden" name="photo_id" value={photo.id} />
							<button class={['hb-like', photo.liked && 'hb-like-on']} disabled={busy === photo.id} aria-pressed={photo.liked} title={likersTitle(photo)}>
								{t()('Like')} {photo.likes}
								<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 21h3V9H2v12Zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2Z" /></svg>
							</button>
						</form>
					{:else}
						<button type="button" class="hb-like" onclick={() => (login = true)} title={likersTitle(photo)}>
							{t()('Like')} {photo.likes}
							<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 21h3V9H2v12Zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2Z" /></svg>
						</button>
					{/if}
				</div>
			</div>
			{#if photo.author}
				<a href={`/home/${encodeURIComponent(photo.author.username)}`} class="hb-photo-author">
					<span class="hb-photo-head"><img src={head(photo.author.look)} alt="" /></span>
					<span class="hb-photo-name">{photo.author.username}</span>
				</a>
			{/if}
		</li>
	{:else}
		<li class="hb-empty">{t()('There is currently no photos')}</li>
	{/each}
</ul>

<div class="col-span-12"><Pager page={data.page} pages={data.pages} /></div>

{#if !data.user}<LoginModal providers={data.socialProviders} bind:open={login} />{/if}
