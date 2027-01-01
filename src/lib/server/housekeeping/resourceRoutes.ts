import { cleanHtml } from '#lib/server/html.ts';
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { audit } from './audit';
import { storeImage, UploadError } from '../uploads';
import { hasPermission } from '../permissions';
import { isTopRank } from './users';
import { deleteRow, formFields, getRow, insertRow, listRows, readForm, resource, RESOURCES, shownName, updateRow, withoutUntouchedCounters, type Resource, type Values } from './resources';

/** The page and form handlers behind /housekeeping/<section>/<resource>[/new|/<id>], shared by every resource. */
const find = (event: RequestEvent, section: Resource['section']): Resource => resource(event.params.resource ?? '', section) ?? error(404, 'Not found');

const plain = (row: Values) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value === null ? null : typeof value === 'bigint' ? Number(value) : value]));

const NOT_ALLOWED = 'Your rank cannot change what hands out currency, badges or balance (it needs the currencies permission).';

/** Whether the staff member may add or change rows of this resource (see Resource.valuable). */
export const mayEdit = async (event: RequestEvent, item: Resource): Promise<boolean> => {
	if (!item.valuable) return true;
	const rank = event.locals.user?.rank ?? 0;
	return (await hasPermission(event.locals.user, 'housekeeping_currencies')) || (await isTopRank(rank));
};

export const sectionIndex = (section: Resource['section']) => () => ({
	resources: RESOURCES.filter((item) => item.section === section).map((item) => ({ key: item.key, title: item.title }))
});

export const listPage = (section: Resource['section']) => async (event: RequestEvent) => {
	const item = find(event, section);
	const fields = await formFields(item);

	return {
		resource: { key: item.key, title: item.title, singular: item.singular, section },
		columns: item.list.map((name) => fields.find((field) => field.name === name)!),
		rows: (await listRows(item)).map(plain),
		/** The most rows the "generate" button makes at once, or null when this list has no generator. */
		generate: item.generator ? item.generator.max : null,
		duplicate: item.duplicable === true
	};
};

export const listActions = (section: Resource['section']) => ({
	/** Makes new rows with a generated, unique value (beta codes): shown afterwards so they can be copied. */
	generate: async (event: RequestEvent) => {
		const item = find(event, section);
		if (!item.generator) return fail(404, { error: 'Unknown row.' });

		const count = Number((await event.request.formData()).get('count'));
		if (!Number.isInteger(count) || count < 1 || count > item.generator.max) return fail(422, { error: `Enter a number from 1 to ${item.generator.max}.` });

		const made: string[] = [];
		for (let attempt = 0; made.length < count && attempt < count * 5; attempt++) {
			const value = item.generator.make();
			// The column is unique: a (very rare) duplicate is simply made again.
			try {
				await insertRow(item, { [item.generator.field]: value });
				made.push(value);
			} catch {
				continue;
			}
		}

		await audit(event, `${item.section}.${item.key}.generate`, null, { count: made.length });
		return { success: `${made.length} new ${item.singular}s.`, generated: made };
	},
	/** Copies a row (its editable fields) and opens the copy, so a similar one is quick to make. */
	duplicate: async (event: RequestEvent) => {
		const item = find(event, section);
		if (!item.duplicable) return fail(404, { error: 'Unknown row.' });

		const id = Number((await event.request.formData()).get('id'));
		const row = Number.isInteger(id) && id > 0 ? await getRow(item, id) : null;
		if (!row) return fail(404, { error: 'Unknown row.' });
		if (!(await mayEdit(event, item))) return fail(403, { error: NOT_ALLOWED });

		const values: Values = Object.fromEntries(item.fields.map((field) => [field.name, row[field.name] ?? null]));
		const copy = await insertRow(item, values);
		await audit(event, `${item.section}.${item.key}.duplicate`, copy, { from: id });

		redirect(303, `/housekeeping/${section}/${item.key}/${copy}?copied`);
	},
	delete: async (event: RequestEvent) => {
		const item = find(event, section);
		const id = Number((await event.request.formData()).get('id'));

		if (!Number.isInteger(id) || id < 1) return fail(422, { error: 'Unknown row.' });

		const before = await getRow(item, id);
		if (!before) return fail(404, { error: 'Unknown row.' });

		await deleteRow(item, id);
		await audit(event, `${item.section}.${item.key}.delete`, id, plain(before));

		return { success: `The ${item.singular} has been removed.` };
	}
});

export const formPage = (section: Resource['section']) => async (event: RequestEvent) => {
	const item = find(event, section);
	const id = event.params.id;
	const row = id === undefined ? null : await getRow(item, Number(id) || 0);

	if (id !== undefined && !row) error(404, 'Not found');

	return {
		resource: { key: item.key, title: item.title, singular: item.singular, section },
		fields: await formFields(item),
		// Rows saved before HTML fields were cleaned on save: cleaned here, because the form's preview shows them.
		row: row ? plain({ ...row, ...Object.fromEntries(item.fields.filter((field) => field.html && typeof row[field.name] === 'string').map((field) => [field.name, cleanHtml(String(row[field.name]))])) }) : null,
		initial: row ? null : Object.fromEntries(item.fields.filter((field) => field.initial).map((field) => [field.name, field.initial!()])),
		saved: event.url.searchParams.has('saved'),
		copied: event.url.searchParams.has('copied')
	};
};

export const formActions = (section: Resource['section']) => ({
	default: async (event: RequestEvent) => {
		const item = find(event, section);
		const form = await event.request.formData();
		if (!(await mayEdit(event, item))) return fail(403, { errors: { form: NOT_ALLOWED }, submitted: {} });
		// A picture uploaded for an image field takes the place of its address.
		for (const field of item.fields.filter((each) => each.type === 'image')) {
			const file = form.get(`${field.name}__upload`);
			if (!(file instanceof File) || file.size === 0) continue;
			try {
				form.set(field.name, `/storage/${await storeImage(file, item.key)}`);
			} catch (problem) {
				if (!(problem instanceof UploadError)) throw problem;
				const submitted = Object.fromEntries(item.fields.map((each) => [each.name, each.type === 'checkbox' ? form.has(each.name) : String(form.get(each.name) ?? '')]));
				return fail(422, { errors: { [field.name]: problem.message }, submitted });
			}
		}
		const result = await readForm(item, form);
		const submitted: Record<string, string | boolean> = Object.fromEntries(item.fields.map((field) => [field.name, field.type === 'checkbox' ? form.has(field.name) : String(form.get(field.name) ?? '')]));

		// What the counters were shown with: a form sent back with an error still says it.
		for (const field of item.fields) if (field.counter && form.has(shownName(field.name))) submitted[shownName(field.name)] = String(form.get(shownName(field.name)));

		if ('errors' in result) return fail(422, { errors: result.errors, submitted });

		let id = event.params.id === undefined ? null : Number(event.params.id) || 0;

		try {
			if (id === null) {
				id = await insertRow(item, result.values);
				await audit(event, `${item.section}.${item.key}.create`, id, plain(result.values));
			} else {
				const before = await getRow(item, id);
				if (!before) error(404, 'Not found');
				const values = withoutUntouchedCounters(item, form, result.values);
				await updateRow(item, id, values);
				await audit(event, `${item.section}.${item.key}.update`, id, { from: plain(before), to: plain(values) });
			}
		} catch (problem) {
			if ((problem as { code?: string }).code === 'ER_DUP_ENTRY') return fail(422, { errors: { form: 'Another row already has this value.' }, submitted });
			throw problem;
		}

		redirect(303, `/housekeeping/${section}/${item.key}/${id}?saved`);
	}
});
