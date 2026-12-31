<script>
	import { writable } from 'svelte/store';
	import { label } from './actions.js';
	const state = writable({ label: 'a' });
	$: value = $state.label;
</script>

<p use:label={value}></p>
