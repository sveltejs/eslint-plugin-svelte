<script>
	import { fromAction as attach, fromAction } from 'svelte/attachments';
	import { foo } from './foo.js';
	let { items } = $props();
</script>

{#each items as attach}
	<div {@attach fromAction(foo)}></div>
{/each}
