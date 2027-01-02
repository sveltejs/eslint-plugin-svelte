<script>
	export let id;
	let href;
	$: href = '/products/' + id;
	let changed;
	$: changed = '/products/' + id;
	function change() {
		changed = id;
	}
</script>

<a {href}>Only one value</a>
<a href={changed} on:click={change}>Changed</a>
