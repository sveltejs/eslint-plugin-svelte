<script>
	let count = $state(0);
	let { doubled, tripled } = $derived(() => ({
		doubled: count * 2,
		tripled: count * 3
	}));
</script>

{doubled}{tripled}
