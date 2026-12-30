<script>
	import { getContext, onMount } from 'svelte';

	const run = (name, callback) => callback(name);
	const runNamed = run.bind(null, 'name');
	runNamed((name) => getContext(name));
	run.call(null, 'name', (name) => getContext(name));
	run.bind(null, 'name', (name) => getContext(name))();

	// The first argument is `this`.
	const onClick = addEventListener.bind(() => getContext('this'), 'click');
	onClick(() => {});
	// The listener is the first argument after the bound arguments.
	onClick(
		() => {},
		() => getContext('options')
	);

	const withDefault = (first, second = getContext('second')) => [first, second];
	const bound = withDefault.bind(null, 1, 2);

	// An own method is not the method of a function.
	const phone = { call: (callback) => callback(), bind: (callback) => callback() };
	phone.call(() => getContext('phone'));
	phone.bind(() => getContext('phone'));

	const args = [null, 'click'];
	const unknown = addEventListener.bind(...args);
	unknown(() => getContext('unknown'));
	onMount(() => {});
</script>

<button on:click={() => bound()}>Click</button>
