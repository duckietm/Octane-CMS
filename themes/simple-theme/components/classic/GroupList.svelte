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
	 * Staff ranks or teams in the 2010 frame: a box per group with its glossy bar in the group's own colour (set in the
	 * housekeeping), its badge, and a card per member with the avatar, name, motto and an online light.
	 */
	let { title, subtitle, groups, imager, badges }: { title: string; subtitle: string; groups: Group[]; imager: string; badges: string } = $props();
	const t = useTranslator();
</script>

<div class="classic-page">
	<header class="classic-groups-head">
		<h1>{title}</h1>
		<p>{subtitle}</p>
	</header>
	{#each groups as group (group.id)}
		<section class="classic-box classic-group">
			<h2 class="classic-box-title" style:--bar={group.color ?? undefined} style:--bar-dark={group.color ?? undefined}>
				{#if group.badge}<img src={`${badges}${group.badge}.gif`} alt="" />{/if}
				<span>{group.name}{#if group.description}<small>{group.description}</small>{/if}</span>
			</h2>
			<div class="classic-box-body">
				<ul class="classic-group-members">
					{#each group.users as user (user.username)}
						<li>
							<a href={`/home/${encodeURIComponent(user.username)}`}>
								<span class="classic-group-avatar"><img src={`${imager}${user.look}&direction=2&head_direction=3&gesture=sml`} alt="" /></span>
								<span class="classic-group-text">
									<b>{user.username}</b>
									<span>{user.motto}</span>
									<span class={['classic-group-status', user.online && 'is-online']}>{user.online ? t()('Online') : t()('Offline')}</span>
								</span>
							</a>
						</li>
					{:else}
						<li class="classic-empty">{t()('There is currently no users in this group')}</li>
					{/each}
				</ul>
			</div>
		</section>
	{:else}
		<p class="classic-box classic-box-body classic-empty">{t()('There is currently nothing to show here')}</p>
	{/each}
</div>
