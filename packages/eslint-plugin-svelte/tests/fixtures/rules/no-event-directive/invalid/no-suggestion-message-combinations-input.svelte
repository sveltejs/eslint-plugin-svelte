<script>
	export let disabled;
	export let tag;
	let open = false;
	const handler = () => {};
</script>

<button disabled on:pointerover><span>forward</span></button>
<button {disabled} on:pointerover|capture><span>forward capture</span></button>
<button {disabled} on:touchstart={handler}><span>touch</span></button>
<button {disabled} on:touchstart><span>forward touch</span></button>
<button {disabled} on:touchstart|capture={handler}><span>touch capture</span></button>
<button {disabled} on:click|once={handler}><span>once</span></button>
<button {disabled} on:click|once><span>forward once</span></button>
<button {disabled} on:click|passive|once={handler}><span>listener</span></button>
<color-picker {disabled} on:change={handler}></color-picker>
<color-picker {disabled} on:touchmove></color-picker>
<color-picker on:change></color-picker>
<color-picker on:pick></color-picker>
<color-picker on:pick|capture={handler}></color-picker>
<svelte:element this={tag} on:click={tag.click} />
<svelte:element this={tag} on:click />
<input bind:value={open} on:input />
<input bind:value={open} on:input={handler} />
<details bind:open on:toggle|once={handler}></details>
