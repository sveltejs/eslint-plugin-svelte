<script>
	import { setContext } from 'svelte';

	const data = await Promise.resolve(),
		api = setContext('api', data); // error
</script>

<p>{api}</p>
