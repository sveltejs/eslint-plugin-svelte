<script>
	import { getContext } from 'svelte';

	const read = (key) => getContext(key);
	read.call(null, 'a');
	read.apply(null, ['b']);
	const bound = read.bind(null, 'c');
	bound();
	read.bind(null, 'd')();
	setTimeout(() => {
		// The function is not called.
		console.log(read.name, read.bind(null, 'e'), read.toString());
	});
</script>

<button on:click={read.name}>Read</button>
