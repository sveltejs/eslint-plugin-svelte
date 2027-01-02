<script>
	import { getAllContexts, hasContext } from 'svelte';

	const hasUser = hasContext('user');
	const contexts = getAllContexts();
</script>

{hasUser}{contexts.size}
