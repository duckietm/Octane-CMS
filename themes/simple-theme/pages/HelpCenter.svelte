<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpCenterData } from '#lib/theme.ts';

	/**
	 * The help center in the 2010 frame (when the help articles are off): the housekeeping's boxes and the rules on the
	 * left, the player's tickets and the small boxes on the right.
	 */
	let { data }: { data: HelpCenterData } = $props();
	const t = useTranslator();
	const big = $derived(data.boxes.filter((box: { small: boolean }) => !box.small));
	const small = $derived(data.boxes.filter((box: { small: boolean }) => box.small));
</script>

<svelte:head><title>{t()('Help center')} - {data.site.hotelName}</title></svelte:head>

{#snippet button(box: HelpCenterData['boxes'][number])}
	{#if box.buttonText && box.buttonUrl}
		<a href={box.buttonUrl} class="classic-button classic-help-button" style:--button={box.buttonColor || undefined} style:--button-dark={box.buttonBorderColor || box.buttonColor || undefined}>{box.buttonText}</a>
	{/if}
{/snippet}

<div class="classic-page">
	{#if page.url.searchParams.has('deleted')}<p class="classic-notice">{t()('The ticket has been deleted!')}</p>{/if}
	<div class="classic-columns">
		<div class="classic-column-main">
			{#each big as box (box.id)}
				<section class="classic-box">
					<h2 class="classic-box-title">{box.name}</h2>
					<div class="classic-box-body classic-help-box">
						{#if box.imageUrl}<img src={box.imageUrl} alt="" class="classic-help-image" />{/if}
						<div>
							<!-- Cleaned on the server. -->
							<div class="classic-text">{@html box.content}</div>
							{@render button(box)}
						</div>
					</div>
				</section>
			{/each}
			<section class="classic-box classic-box-orange">
				<h2 class="classic-box-title">{t()('Rules')}</h2>
				<div class="classic-box-body">
					<p>{t()('Please follow these rules, so everyone can have a good time.')}</p>
					<a href="/help-center/rules" class="classic-more">{t()('Read the rules')} &raquo;</a>
				</div>
			</section>
		</div>

		<aside class="classic-column-side">
			<section class="classic-box classic-box-green">
				<h2 class="classic-box-title">{t()('My tickets')}</h2>
				<div class="classic-box-body">
					<p class="classic-help-lead">{t()('Ask the staff for help')}</p>
					<a href="/help-center/tickets/create" class="classic-button classic-button-green">{t()('Create a ticket')}</a>
					<ul class="classic-help-tickets">
						{#each data.mine as ticket (ticket.id)}
							<li><a href={`/help-center/tickets/${ticket.id}`}><span class={['classic-help-dot', ticket.open && 'is-open']}></span>{ticket.title}</a></li>
						{:else}
							<li class="classic-empty">{t()('You have no tickets.')}</li>
						{/each}
					</ul>
					{#if data.manage}<a href="/help-center/tickets/all" class="classic-more">{t()('Open tickets')} &raquo;</a>{/if}
				</div>
			</section>
			{#each small as box (box.id)}
				<section class="classic-box">
					<h2 class="classic-box-title">{box.name}</h2>
					<div class="classic-box-body">
						<div class="classic-text">{@html box.content}</div>
						{@render button(box)}
					</div>
				</section>
			{/each}
		</aside>
	</div>
</div>
