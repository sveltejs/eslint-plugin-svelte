<script>
	import * as actions from './actions.svelte.js';
	export let label = 'Toggle';
</script>

<input use:actions.restoreDraft />
<p>{label}</p>
