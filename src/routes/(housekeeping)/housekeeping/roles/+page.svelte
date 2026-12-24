<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Website roles')} subtitle={t()('Sets of website permissions you give to players apart from their rank, such as a news writer. They only add to what the rank gives, and the hotel never sees them.')} />
<Flash error={form?.error ?? null} />

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<div class="xl:col-span-2">
		<Panel title={t()('Roles')} flush>
			{#if data.roles.length === 0}
				<p class="hk-muted p-4 text-sm">{t()('No roles yet. Make the first one on the right.')}</p>
			{:else}
				<div class="hk-table-wrap">
					<table class="hk-table">
						<thead><tr><th>{t()('Role')}</th><th>{t()('Permissions')}</th><th class="hk-num">{t()('Players')}</th><th class="hk-actions"></th></tr></thead>
						<tbody>
							{#each data.roles as role (role.id)}
								<tr>
									<td>
										<a href={`/housekeeping/roles/${role.id}`} class="hk-row-link inline-flex items-center gap-2"><span class="inline-block h-3 w-3 rounded-full" style:background-color={role.color ?? 'var(--hk-muted, #8a99ad)'}></span>{role.name}</a>
										{#if role.description}<div class="hk-help max-w-md truncate">{role.description}</div>{/if}
									</td>
									<td>
										{#if role.permissions.length === 0}<span class="hk-muted">–</span>{:else}
											<span class="flex flex-wrap gap-1">{#each role.permissions.slice(0, 4) as key (key)}<span class="hk-badge hk-mono">{key}</span>{/each}{#if role.permissions.length > 4}<span class="hk-badge">+{role.permissions.length - 4}</span>{/if}</span>
										{/if}
									</td>
									<td class="hk-num">{role.members.toLocaleString(data.locale)}</td>
									<td class="hk-actions"><a href={`/housekeeping/roles/${role.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Edit')}</a></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Panel>
	</div>

	<form method="POST" action="?/create" {@attach enhance()}>
		<Panel title={t()('New role')}>
			<div class="hk-form-grid">
				<label class="hk-field"><span class="hk-label">{t()('Name')}</span><input name="name" required minlength="2" maxlength="50" placeholder={t()('News writer')} class="hk-input" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Description')}</span><input name="description" maxlength="255" class="hk-input" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Colour')}</span><input name="color" type="color" value="#1e8ad6" class="hk-input h-10 w-20 p-1" /></label>
			</div>
			{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Make the role')}</button>{/snippet}
		</Panel>
	</form>
</div>
