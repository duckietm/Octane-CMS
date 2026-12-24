<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** One website role: its name and permissions, and the players who have it. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	const date = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '–');
	const groups = $derived([
		{ title: t()('Housekeeping'), rows: data.permissions.filter((p) => p.key.startsWith('housekeeping')) },
		{ title: t()('Website'), rows: data.permissions.filter((p) => !p.key.startsWith('housekeeping')) }
	]);
	const granted = $derived(data.permissions.filter((p) => p.granted).length);
</script>

<PageHead title={data.role.name} subtitle={data.role.description ?? t()('Website role')}>
	{#snippet actions()}
		<a href="/housekeeping/roles" class="hk-btn"><Icon name="back" />{t()('Website roles')}</a>
		<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this role and take it from its :n players?', { n: data.members.length }))) cancel(); })}>
			<button class="hk-btn hk-btn-ghost hk-danger-text"><Icon name="trash" />{t()('Delete')}</button>
		</form>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : data.notice ? t()(data.notice) : null} error={form && 'error' in form ? form.error : null} />

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<form method="POST" action="?/save" {@attach enhance(keep)} class="xl:col-span-2">
		<Panel title={t()('Role')} subtitle={t()(':n permissions', { n: granted })}>
			<div class="hk-form-grid hk-two mb-5">
				<label class="hk-field"><span class="hk-label">{t()('Name')}</span><input name="name" required minlength="2" maxlength="50" value={data.role.name} class="hk-input" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Colour')}</span><input name="color" type="color" value={data.role.color ?? '#1e8ad6'} class="hk-input h-10 w-20 p-1" /></label>
				<label class="hk-field hk-span"><span class="hk-label">{t()('Description')}</span><input name="description" maxlength="255" value={data.role.description ?? ''} class="hk-input" /></label>
			</div>
			<p class="hk-muted mb-3 text-sm">{t()('Greyed permissions are ones you do not have yourself: you cannot add or remove them.')}</p>
			{#each groups as group (group.title)}
				<h3 class="hk-label mt-4 mb-2">{group.title}</h3>
				<ul class="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
					{#each group.rows as permission (permission.key)}
						<li>
							<label class={['hk-check-row items-start', !permission.mayChange && 'opacity-50']} title={permission.mayChange ? '' : t()('You do not have this permission.')}>
								<input type="checkbox" name="permission" value={permission.key} checked={permission.granted} disabled={!permission.mayChange} class="hk-check mt-1" />
								<!-- A permission one may not change keeps its state: a disabled box is not sent. -->
								{#if !permission.mayChange && permission.granted}<input type="hidden" name="permission" value={permission.key} />{/if}
								<span><span class="hk-mono text-sm">{permission.key}</span>{#if permission.description}<span class="hk-help block">{permission.description}</span>{/if}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/each}
			{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save')}</button>{/snippet}
		</Panel>
	</form>

	<Panel title={t()('Players with this role')} subtitle={t()(':n players', { n: data.members.length })} flush>
		<form method="POST" action="?/add" {@attach enhance()} class="hk-toolbar p-4">
			<input name="username" required maxlength="50" placeholder={t()('Username')} aria-label={t()('Username')} class="hk-input flex-1" />
			<button class="hk-btn hk-btn-primary">{t()('Give')}</button>
		</form>
		{#if data.members.length === 0}
			<p class="hk-muted px-4 pb-4 text-sm">{t()('Nobody has this role yet.')}</p>
		{:else}
			<ul class="hk-feed">
				{#each data.members as member (member.id)}
					<li class="flex items-center gap-3">
						<img src={`${data.site.avatarImager}${member.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" class="h-8 w-8 object-none" loading="lazy" />
						<span class="flex-1">
							<a href={`/housekeeping/users/${member.id}`} class="font-semibold">{member.username}</a>
							<span class="hk-help block">{member.grantedBy ? t()('Given by :name on :date', { name: member.grantedBy, date: date(member.since) }) : date(member.since)}</span>
						</span>
						<form method="POST" action="?/remove" {@attach enhance()}>
							<input type="hidden" name="user_id" value={member.id} />
							<button class="hk-btn hk-btn-ghost hk-btn-sm" aria-label={`${t()('Take away')} ${member.username}`}>{t()('Take away')}</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</Panel>
</div>
