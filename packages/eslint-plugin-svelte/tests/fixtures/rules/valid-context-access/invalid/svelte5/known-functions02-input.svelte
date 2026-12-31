<script>
	import { createRawSnippet, getContext, setContext } from 'svelte';

	import { Tween } from 'svelte/motion';
	import { createSubscriber } from 'svelte/reactivity';
	import { fromStore, readable, toStore } from 'svelte/store';

	const subscribe = createSubscriber(() => () => getContext('bus').disconnect()); // error
	const write = createSubscriber(() => {
		setContext('answer', 42); // error
	});
	$effect(() => {
		subscribe();
		write();
	});

	const store = fromStore(readable('', () => () => getContext('bus'))); // error
	const writable = toStore(
		() => 1,
		() => getContext('bus') // error
	);
	const tween = new Tween(0, {
		interpolate: () => () => getContext('interpolate') // error
	});
	const snippet = createRawSnippet(() => ({
		render: () => '<p>Text</p>',
		setup: () => () => getContext('bus') // error
	}));
	const observer = new ResizeObserver(() => getContext('bus')); // error
</script>

<button onclick={() => writable.set(1)}>{store.current} {tween.current} {observer}</button>
{@render snippet()}
