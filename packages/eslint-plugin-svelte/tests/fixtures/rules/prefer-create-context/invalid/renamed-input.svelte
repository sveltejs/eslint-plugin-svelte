<script>
	import { getContext as get, setContext as set } from 'svelte';

	set('user', 1);
	const user = get('user');
</script>

{user}
