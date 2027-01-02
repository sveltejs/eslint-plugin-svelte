<script>
	import { getContext, setContext } from 'svelte';

	const p = Promise.resolve().then(() => {
		setContext('a', 1); // error
	});

	Promise.resolve().then(() => {
		console.log(getContext('a')); // error
	});

	Promise.resolve()
		.then(() => {
			setContext('a', 1); // error
		})
		.finally(() => {});

	Promise.resolve().finally(() => {
		setContext('a', 1); // error
	});

	Promise.resolve().then(null, () => {
		setContext('a', 1); // error
	});

	p?.then(() => {
		setContext('a', 1); // error
	});
</script>
