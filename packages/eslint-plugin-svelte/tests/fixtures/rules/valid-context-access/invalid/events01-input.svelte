<script>
	import { getContext, setContext } from 'svelte';

	const save = () => getContext('save'); // error
	const open = () => getContext('open'); // error
	const helper = () => setContext('helper', 1); // error
	const key = () => getContext('key'); // error
	let disabled = false;
</script>

<svelte:window on:keydown={key} />
<button on:click={save}>Save</button>
<button onclick={open}>Open</button>
<button on:click={() => helper()} {...$$restProps}>Helper</button>
<button on:click={() => getContext('inline')}>Inline</button>
<button onclick={disabled ? null : () => getContext('conditional')}>Conditional</button>
<button {...$$restProps} onclick={() => getContext('after-spread')}>After spread</button>
<svelte:element this={"button"} onclick={() => getContext('element')}>Element</svelte:element>
