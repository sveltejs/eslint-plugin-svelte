<script>
	export let kind = 'a';
	let name = 'b';
	let bound = 'c';
	function change() {
		name = 'd';
	}
</script>

<b class={kind}>1</b>
<b class={name} on:click={change}>2</b>
<b class={bound}>3</b>
<b class={bound}>3</b>
<input bind:value={bound} />

<style>
	.other {
		color: red;
	}
</style>
