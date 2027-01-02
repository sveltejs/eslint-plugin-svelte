<script>
	import { writable } from 'svelte/store';

	const derived = writable((key) => key);
	let title = $derived('title');
</script>

{title}
