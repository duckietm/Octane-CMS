<script lang="ts">
	import { page } from '$app/state';
	import Layout from '#theme/Layout.svelte';
	import ErrorPage from '#theme/pages/Error.svelte';
	import type { LayoutData } from './$types';

	/**
	 * Every error of the site (an unknown address, a missing article, a page that failed): the theme's error page inside
	 * the theme's own layout, so the visitor keeps the menu. The housekeeping, the game and the maintenance page have no
	 * site layout: there the error page stands alone.
	 */
	const data = $derived(page.data as LayoutData);
	const bare = $derived(/^\/(housekeeping|game|maintenance)(\/|$)/.test(page.url.pathname) || !page.data?.site);
	const props = $derived({ status: page.status, message: page.error?.message ?? '', hotel: data?.site?.hotelName ?? '' });
</script>

{#if bare}
	<ErrorPage {...props} bare />
{:else}
	<Layout {data}><ErrorPage {...props} /></Layout>
{/if}
