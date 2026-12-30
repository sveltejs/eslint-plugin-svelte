<script>
	import { foo } from './foo.js'; // @ts-ignore
	import TrailingCommentInput from './trailing-comment-input.svelte';
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<TrailingCommentInput depth={foo(depth)} />
{/if}
