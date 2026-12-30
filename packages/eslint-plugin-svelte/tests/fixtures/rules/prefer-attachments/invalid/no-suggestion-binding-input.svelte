<script>
	import { mask } from './actions.js';
	let value = $state('');
	let input = $state();
</script>

<input use:mask bind:value />
<input use:mask bind:this={input} />
