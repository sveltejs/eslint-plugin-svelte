<script>
	import { getContext, onMount } from 'svelte';

	const onClick = window.addEventListener.bind(window, 'click');
	onClick(() => getContext('user')); // error
	onClick({ handleEvent: () => getContext('user') }); // error

	const onEvent = document.addEventListener.bind(document);
	const onKey = onEvent.bind(null, 'keydown');
	onKey(() => getContext('user')); // error

	const start = setTimeout.bind(window, () => getContext('user')); // error
	start(100);
	setTimeout.call(window, () => getContext('user')); // error
	onMount.call(null, () => getContext('user')); // error
	onMount.bind(null, () => getContext('user'))(); // error

	const later = (ms, callback) => setTimeout(callback, ms);
	const soon = later.bind(null, 0);
	soon(() => getContext('user')); // error
	later.call(null, 0, () => getContext('user')); // error
	const once = later.bind(null, 0, () => getContext('user')); // error
	once();

	const run = (callback) => callback();
	const handler = run.bind(null, () => getContext('user')); // error

	const read = (name = getContext('name')) => name; // error
	setTimeout(() => read());

	const listen = (node) => {
		const on = node.addEventListener.bind(node, 'click');
		on(() => getContext('user')); // error
	};
</script>

<button on:click={handler} use:listen>Click</button>
