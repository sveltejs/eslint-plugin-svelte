<script>
	import * as svelte from 'svelte';

	svelte.setContext('user', 1);
	const user = svelte.getContext('user');
</script>

{user}
