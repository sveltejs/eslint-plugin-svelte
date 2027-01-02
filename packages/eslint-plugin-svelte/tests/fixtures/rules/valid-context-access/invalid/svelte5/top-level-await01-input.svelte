<script>
	import { setContext } from 'svelte';

	const data = await fetch('/api');
	setContext('a', data); // error
</script>
