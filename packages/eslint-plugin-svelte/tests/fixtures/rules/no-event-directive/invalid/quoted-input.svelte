<svelte:options runes={true} />

<script>
	const handler = () => {};
</script>

<button is="my-button" on:focus="{(e) => console.log(e.type)}">a</button>
<button is="my-button" on:focus='{handler}'on:blur = "{handler}"class="a">b</button>
<button on:click="{handler}"/>
