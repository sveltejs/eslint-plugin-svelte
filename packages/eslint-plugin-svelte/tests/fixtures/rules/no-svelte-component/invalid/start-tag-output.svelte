<script>
	let { X, item } = $props();
	const Raw = $state.raw(X);
	const By = $derived.by(() => X);
</script>

<X a=1/>
<item._Comp/>
<item.$Comp />
<Raw />
<By />
<X header="a">
	{#snippet footer()}b{/snippet}
</X>
