<script>
	import { foo } from './foo.js';
	import TrailingCommentInput from './trailing-comment-input.svelte'; // @ts-ignore
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<TrailingCommentInput depth={foo(depth)} />
{/if}
