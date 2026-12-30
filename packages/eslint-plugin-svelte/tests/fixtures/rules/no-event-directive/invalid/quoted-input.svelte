<svelte:options runes={true} />

<script>
	const handler = () => {};
</script>

<color-picker on:pick="{(e) => console.log(e.detail)}"></color-picker>
<color-picker on:pick='{handler}'on:open = "{handler}"class="a"></color-picker>
<button on:click="{handler}"/>
