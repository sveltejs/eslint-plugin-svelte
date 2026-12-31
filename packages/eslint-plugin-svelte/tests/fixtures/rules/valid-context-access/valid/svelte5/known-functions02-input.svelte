<script>
	import { createRawSnippet, getContext, hydratable } from 'svelte';

	import { Tween } from 'svelte/motion';
	import { createSubscriber } from 'svelte/reactivity';
	import { toStore } from 'svelte/store';

	const subscribe = createSubscriber(() => {
		getContext('bus').connect();
	});
	$effect(() => {
		subscribe();
	});
	const tween = Tween.of(() => getContext('value'));
	const store = toStore(() => getContext('value'));
	const snippet = createRawSnippet(() => ({
		render: () => getContext('html'),
		setup: () => {
			getContext('bus').connect();
		}
	}));
	const value = hydratable('key', () => getContext('value'));
</script>

{tween.current}
{$store}
{value}
{@render snippet()}
