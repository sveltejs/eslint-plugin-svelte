<script>
	import { getContext } from 'svelte';

	import { derived, get, readable } from 'svelte/store';

	const user = readable('', (set) => {
		set(getContext('user'));
	});
	const name = derived(user, (value) => value ?? getContext('name'));
	const format = derived(user, (value) => () => getContext(value));

	// It unsubscribes immediately.
	const once = readable('', () => () => getContext('bus'));
	get(once);
	const unused = readable('', () => () => getContext('bus'));
</script>

{$user}
{$name}
{$format()}
