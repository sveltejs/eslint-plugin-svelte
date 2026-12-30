<script>
	import { getContext, setContext } from 'svelte';
	setContext('ok', 1);
	let cond;
	function helper() {
		getContext('a');
	}
	function helper2() {
		getContext('a');
	}
</script>

<p>{await 1}</p>
<button onclick={cond ? () => getContext('a') : null}>x</button>
<button
	onclick={() => {
		helper();
	}}>x</button
>
<svelte:window on:click={() => getContext('a')} onkeydown={helper2} />
<input bind:value={() => getContext('v'), (v) => getContext('w')} />
{#snippet s()}{getContext('a')}{setContext('b', 1)}{/snippet}
{#each getContext('items') as item (item.id)}<b onclick={() => item.f()}></b>{/each}
<div style:color={getContext('a')} class:x={() => 1}></div>
{#await getContext('p') then v}{v}{/await}
{#await getContext('p') then v}<i on:click={v}></i>{/await}
