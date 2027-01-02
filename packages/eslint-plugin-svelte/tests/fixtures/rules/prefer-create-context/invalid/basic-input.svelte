<script>
	import { getContext, setContext } from 'svelte';

	setContext('user', { name: 'Svelte' });
	const user = getContext('user');
</script>

{user.name}
