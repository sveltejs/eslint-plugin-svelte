<script>
	import { writable } from 'svelte/store';

	const state = writable('');
</script>

<!-- svelte-ignore a11y_autofocus a11y-missing-attribute -->
<img src={$state} autofocus />
