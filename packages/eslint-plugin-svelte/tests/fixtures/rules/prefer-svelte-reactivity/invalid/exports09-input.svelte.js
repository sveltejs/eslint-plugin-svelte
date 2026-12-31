import { browser } from '$app/environment';

const root = browser ? window : globalThis;

export const params = new root.URLSearchParams(root.location?.search);
params.delete('debug');

export const date = new root.Date();
