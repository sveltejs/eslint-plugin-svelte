<script>
	let { attrs } = $props();
	const known = { class: 'menu' };
</script>

<a {...attrs}>Unknown</a>
<a {...known}>No link</a>
