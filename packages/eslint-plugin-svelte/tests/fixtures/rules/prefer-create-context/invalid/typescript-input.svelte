<script lang="ts">
	import { getContext } from 'svelte';

	const user = getContext<{ name: string }>('user');
</script>

{user.name}
