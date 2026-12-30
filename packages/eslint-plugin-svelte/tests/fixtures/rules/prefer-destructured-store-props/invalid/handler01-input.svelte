<script>
	import { writable } from 'svelte/store';
	const cart = writable({ quantity: 0, prices: [1] });
	let message = '';
	$: ({ prices } = $cart);
</script>

{#each [1, 5] as quantity}
	<button
		on:click={() => {
			$cart.quantity += quantity;
			message = 'In cart: ' + $cart.quantity + $cart.prices;
		}}>Add {quantity}</button
	>
{/each}
<p>{message} {prices.map((price) => price * $cart.quantity)}</p>
