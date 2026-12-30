<script>
	import { fromAction as attach } from 'svelte/attachments';
	import { foo } from './foo.js';
	let { items } = $props();
</script>

{#each items as attach}
	<div use:foo></div>
{/each}
