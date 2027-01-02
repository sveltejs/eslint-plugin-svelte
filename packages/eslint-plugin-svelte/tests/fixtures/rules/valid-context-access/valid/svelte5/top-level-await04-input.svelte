<script>
	import { setContext } from 'svelte';

	let { mode } = $props();

	switch (mode) {
		case 'remote': {
			const data = await Promise.resolve(1);
			console.log(data);
			break;
		}
		default:
			setContext('mode', 'local');
	}
</script>
