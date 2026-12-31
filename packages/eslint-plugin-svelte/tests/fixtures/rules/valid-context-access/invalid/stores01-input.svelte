<script>
	import { getContext } from 'svelte';

	import { derived, get, readable, readonly, writable } from 'svelte/store';

	const user = readable('', (set) => {
		set('sam');
		return () => getContext('bus').disconnect(); // error
	});
	const count = writable(0, () => () => getContext('bus')); // error
	const source = readable(0, () => () => getContext('bus')); // error
	const double = derived([source], ([value]) => value * 2);
	const exposed = readonly(writable(0, () => () => getContext('bus'))); // error
	const cleaned = derived(count, (value, set) => () => getContext('bus')); // error

	const manual = readable(0, () => {
		getContext('start'); // error
	});
</script>

<button on:click={() => get(manual)}>{$user} {$count} {$double} {$exposed} {$cleaned}</button>
