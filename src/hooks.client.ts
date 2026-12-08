import type { HandleClientError } from '@sveltejs/kit/hooks';
import { reportError } from '#lib/reportError.ts';

/**
 * An unexpected error while moving between pages in the browser (a load or a component that threw: kind `unknown`)
 * reaches the housekeeping's error log. A page that does not exist or an error raised on purpose is not reported.
 */
export const handleError: HandleClientError = ({ kind, error }) => {
	if (kind === 'unknown') reportError(error, 'navigation');
};
