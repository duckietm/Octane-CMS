declare const __OCTANE_BUILD__: string;

/** This build's cache number (BUILD_ID, else the build time): new on every build. Empty in `vite dev` and tests. */
export const buildId: string = typeof __OCTANE_BUILD__ === 'string' ? __OCTANE_BUILD__ : '';

/**
 * Adds the build's cache number to an address the build could not see (one put together at run time), so a CDN
 * fetches it afresh after a deploy. An address that already has a query, or a build without a number, is left alone.
 */
export const withBuild = (url: string): string => (!buildId || url.includes('?') ? url : `${url}?v=${buildId}`);
