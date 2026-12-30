<script>
	import { setContext, onMount } from 'svelte';

	const a = 1,
		fn = () => setContext('a', a); // error
	onMount(() => {
		fn();
	});

	function setup() {
		const localHelper = () => setContext('b', 2); // error
		onMount(() => {
			localHelper();
		});
	}
	setup();

	function handler() {
		setContext('c', 3); // error
	}
	onMount(handler);

	function thenHandler() {
		setContext('d', 4); // error
	}
	Promise.resolve().then(thenHandler);

	function clickHandler() {
		setContext('e', 5); // error
	}

	const alias = () => setContext('f', 6); // error
	const alias2 = alias;
	setTimeout(alias2);

	let assigned;
	assigned = () => setContext('g', 7); // error
	onMount(() => assigned?.());

	const bound = () => setContext('h', 8); // error
	onMount(bound.bind(null));

	const called = () => setContext('i', 9); // error
	onMount(() => called.call(null));

	const mapped = () => setContext('j', 10); // error
	onMount(() => [1].map(mapped));

	const maybe = () => setContext('k', 11); // error
	onMount(a ? maybe : null);

	const recursive = (n) => {
		if (n) recursive(n - 1);
		setContext('l', 12); // error
	};
	onMount(() => recursive(1));
</script>

<button on:click={clickHandler}>Click</button>
