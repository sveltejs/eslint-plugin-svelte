<script>
	import { getContext, onMount } from 'svelte';

	const run = (fn) => fn();
	run(() => getContext('a'));
	const get = run(() => () => getContext('b'));
	get();
	onMount(() => {
		// `run` is also called here, but not with the callbacks above.
		run(() => {});
	});

	function ignore(fn) {}
	ignore(() => getContext('c'));
	onMount(() => ignore(() => getContext('c')));

	function withDefault(fn = () => getContext('d')) {
		fn();
	}
	withDefault();
	onMount(() => withDefault(() => {}));

	const recursive = (fn, n) => {
		if (n) recursive(fn, n - 1);
		else recursive(() => fn(), n);
		fn();
	};
	recursive(() => getContext('e'), 2);

	const a = (fn) => b(fn);
	const b = (fn) => a(fn);
	a(() => getContext('f'));

	const queue = { setTimeout: (fn) => fn(), then: (fn) => fn(), addEventListener: (_, fn) => fn() };
	queue.setTimeout(() => getContext('g'));
	queue.then(() => getContext('h'));
	queue.addEventListener('a', () => getContext('i'));
</script>
