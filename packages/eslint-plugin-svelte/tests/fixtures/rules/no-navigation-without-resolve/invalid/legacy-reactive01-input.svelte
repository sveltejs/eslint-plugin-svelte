<script>
	export let id;
	$: href = '/products/' + id;
	$: changed = '/products/' + id;
	function change() {
		changed = id;
	}
</script>

<a {href}>Item</a>
<a href={changed} on:click={change}>Changed</a>
