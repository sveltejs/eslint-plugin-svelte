<script>
	import { resolve } from '$app/paths';

	let count = $state(0);
	let others = $state(0);
	const total = $derived(count + others);
</script>

<a href={(total && resolve('/cart')) || '/empty'}>Go</a>
<a href={'/page/' + (count + 1)}>Go</a>
