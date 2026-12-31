<script>
	$: /** @type {number} */ (count) = 0;
	$: [(first)] = [];
	$: ({ second: (second) = 1 } = {});
	$: (whole = 0);
	$: ({ inner } = {});
</script>

{count}{first}{second}{whole}{inner}
