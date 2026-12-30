<script lang="ts">
	import type { Action } from 'svelte/action';
	const notify: Action<HTMLElement, undefined, { 'on:ready'?: () => void }> = (node) => {
		queueMicrotask(() => node.dispatchEvent(new CustomEvent('ready')));
	};
</script>

<div use:notify on:ready={() => console.log('ready')}></div>
<button on:click={() => {}}>a</button>
