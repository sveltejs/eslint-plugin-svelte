<script>
	import { getContext, setContext, onMount } from 'svelte';

	function setup() {
		const helper = () => setContext('a', 1); // error
		onMount(() => {
			helper();
		});
	}
	setup();

	function handler() {
		setContext('b', 2); // error
	}
	onMount(handler);

	function onFulfilled() {
		setContext('c', 3); // error
	}
	Promise.resolve().then(onFulfilled);

	const original = () => setContext('d', 4); // error
	const alias = original;
	setTimeout(alias);

	const conditional = () => setContext('e', 5); // error
	onMount(Math.random() > 0.5 ? conditional : null);

	const recursive = (n) => {
		if (n) recursive(n - 1);
		setContext('f', 6); // error
	};
	onMount(() => recursive(1));

	async function load() {
		await Promise.resolve();
		afterAwait();
	}
	const afterAwait = () => getContext('g'); // error

	const onclick = function () {
		getContext('h'); // error
	};

	const get = getContext;
	onMount(() => {
		(() => get('i'))(); // error
	});
</script>

<button on:click={() => load()}>Load</button>
<button {onclick}>Click</button>
