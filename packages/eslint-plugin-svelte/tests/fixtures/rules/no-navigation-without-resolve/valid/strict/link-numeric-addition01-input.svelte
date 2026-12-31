<script>
	import { resolve } from '$app/paths';

	let count = $state(0);
	let others = $state(0);
	const total = $derived(count + others);
</script>

<a href={total || resolve('/cart')}>Cart</a>
<a href={resolve('/cart') + '?page=' + (count + 1)}>Cart</a>
