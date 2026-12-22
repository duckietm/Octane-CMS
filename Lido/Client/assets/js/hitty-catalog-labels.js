export function catalogLabel(text) {
    return typeof text === 'string' ? text.replace(/^(\s*)(\p{Ll})/u, (_, space, initial) => space + initial.toLocaleUpperCase('es-PE')) : text;
}
