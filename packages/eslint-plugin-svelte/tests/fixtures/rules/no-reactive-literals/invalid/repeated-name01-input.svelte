<script>
	$: [_, _, status = 'idle'] = [];
	$: ({ a, b: [a] = [] } = {});
	$: [c, ...c] = [];
	$: ({ d, e: { f } = {} } = {});
</script>

{status}{a}{c}{d}{f}
