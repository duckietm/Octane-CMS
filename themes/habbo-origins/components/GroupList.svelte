<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	interface Group {
		id: number;
		name: string;
		badge: string | null;
		color: string | null;
		background: string | null;
		description: string | null;
		users: { username: string; look: string; motto: string; online: boolean }[];
	}

	/**
	 * habbo-origins' staff ranks or teams: per group an Origins box whose title bar takes the group's colour (badge and
	 * description in it), each member a card with the full avatar, name, motto and an online light.
	 */
	let { groups, imager, badges }: { groups: Group[]; imager: string; badges: string } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

{#each groups as group (group.id)}
	<section class="ho-panel ho-group" aria-labelledby={`ho-group-${group.id}`}>
		<div class="ho-group-head" style:background-color={group.color || undefined}>
			{#if group.badge}<img src={`${badges}${group.badge}.gif`} alt="" />{/if}
			<div>
				<h2 id={`ho-group-${group.id}`}>{group.name}</h2>
				{#if group.description}<p>{group.description}</p>{/if}
			</div>
		</div>
		<div class="ho-panel-body">
			{#if group.users.length === 0}
				<p class="ho-muted">{t('There is currently no users in this group')}</p>
			{:else}
				<ul class="ho-members">
					{#each group.users as user (user.username)}
						<li>
							<a href={`/home/${encodeURIComponent(user.username)}`} class="ho-member">
								<img src={`${imager}${user.look}&direction=2&head_direction=3&gesture=sml`} alt="" loading="lazy" />
								<span class="ho-member-text">
									<b>{user.username}</b>
									{#if user.motto}<small>{user.motto}</small>{/if}
								</span>
								<span class={['ho-online', user.online && 'ho-online-on']} title={user.online ? t('Online') : t('Offline')}><span class="sr-only">{user.online ? t('Online') : t('Offline')}</span></span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>
{/each}
