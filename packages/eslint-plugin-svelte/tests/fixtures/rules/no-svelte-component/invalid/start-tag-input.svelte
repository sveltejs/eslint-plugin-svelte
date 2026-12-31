<script>
	let { X, item } = $props();
	const Raw = $state.raw(X);
	const By = $derived.by(() => X);
</script>

<svelte:component a=1 this={X}/>
<svelte:component this={item._Comp}/>
<svelte:component this={item.$Comp} />
<svelte:component this={Raw} />
<svelte:component this={By} />
<svelte:component this={X} header="a">
	{#snippet footer()}b{/snippet}
</svelte:component>
