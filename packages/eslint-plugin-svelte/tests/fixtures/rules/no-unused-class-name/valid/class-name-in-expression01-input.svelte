<script>
	export let kind = 'a';
	let name = 'b';
	let bound = 'c';
	const none = null;
	const x = `x-${y}`;
	const y = `y-${x}`;
	function change() {
		name = 'd';
	}
</script>

<!-- The element does not always have these classes. -->
<b class={kind}>1</b>
<b class={name} on:click={change}>2</b>
<b class={bound}>3</b>
<input bind:value={bound} />
<b class={none && 'on'}>4</b>
<b class={none}>5</b>
<b class={kind && 'on'}>6</b>
<b class={x}>7</b>
<b class={kind === 'a' ? 'on' : 'off'}>8</b>
<b class="btn{kind ? '-on' : ''}">9</b>
<b class="used {'used'}">10</b>

<style>
	.used {
		color: red;
	}
</style>
