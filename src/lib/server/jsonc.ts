/** JSON with // and /* *\/ comments and trailing commas, as the client reads its configuration (JSONC). */
export const parseJsonc = (text: string): unknown => {
	// Most files have none of that, and the clothes' data is megabytes.
	try {
		return JSON.parse(text);
	} catch {
		// Then with the comments out.
	}

	let out = '';
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (char === '"') {
			const start = index;
			for (index++; index < text.length && text[index] !== '"'; index++) if (text[index] === '\\') index++;
			out += text.slice(start, index + 1);
		} else if (char === '/' && text[index + 1] === '/') {
			while (index < text.length && text[index] !== '\n') index++;
			out += '\n';
		} else if (char === '/' && text[index + 1] === '*') {
			index = text.indexOf('*/', index + 2);
			if (index < 0) break;
			index++;
		} else out += char;
	}
	return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
};
