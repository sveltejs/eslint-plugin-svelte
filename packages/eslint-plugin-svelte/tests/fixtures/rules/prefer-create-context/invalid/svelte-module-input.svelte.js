import { setContext } from 'svelte';

export function setUser(name) {
	const user = $state({ name });
	setContext('user', user);
}
