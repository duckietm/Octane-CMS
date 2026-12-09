<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * The help center's side column: the search in a steel box (not on the front page, which has its own), the page's
	 * own boxes (children), then where to go when the articles do not help: Submit a request, My requests and the rules.
	 */
	let { query = '', loggedIn = false, search = true, children }: { query?: string; loggedIn?: boolean; search?: boolean; children?: Snippet } = $props();
	const t = useTranslator();
</script>

<aside class="ho-split-side">
	{#if search}
		<section class="ho-signin ho-frame">
			<h2 class="ho-signin-head">{t()('Search')}</h2>
			<div class="ho-signin-body">
				<form role="search" action="/help-center/search" method="GET" class="ho-help-search">
					<input type="search" name="query" value={query} maxlength="100" class="ho-field" placeholder={t()('Search')} aria-label={t()('Search')} />
					<button class="ho-button">{t()('Search')}</button>
				</form>
			</div>
		</section>
	{/if}
	{@render children?.()}
	<section class="ho-panel">
		<h2 class="ho-panel-title">{t()('Have more questions?')}</h2>
		<div class="ho-panel-body">
			<a href="/help-center/tickets/create" class="ho-button ho-button-green">{t()('Submit a request')}</a>
			{#if loggedIn}<a href="/help-center/requests" class="ho-help-side-link">{t()('My requests')} »</a>{/if}
			<a href="/help-center/rules" class="ho-help-side-link">{t()('Rules')} »</a>
		</div>
	</section>
</aside>
