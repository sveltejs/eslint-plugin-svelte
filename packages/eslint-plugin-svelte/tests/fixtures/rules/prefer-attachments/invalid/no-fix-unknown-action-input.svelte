<script>
	import { a, b } from './foo.js';
	let { action, actions, cond } = $props();
	let current = $state(a);
	const maybe = cond ? b : null;
</script>

<div use:action></div>
<div use:current></div>
<div use:maybe></div>
{#each actions as item}
	<div use:item></div>
{/each}
