import App from './App.svelte';
import type { Component, ComponentConstructorOptions } from './types';

export function start(target: HTMLElement) {
	new (App as unknown as Component)({ target });
	new (<any>App)({ target });
	new App!({ target });
	new (App<string>)({ target });
	new App({ target } as const);
	new App({ target } satisfies ComponentConstructorOptions);
	new App({ target });
}
