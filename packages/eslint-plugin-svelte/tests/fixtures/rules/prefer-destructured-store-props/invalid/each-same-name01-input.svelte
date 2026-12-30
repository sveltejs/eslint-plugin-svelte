<script>
	import { writable } from 'svelte/store';
	const user = writable(null);
	const cart = writable({ quantity: 0 });
	const items = writable([1, 2, 3]);
	const inventory = writable({ stock: { apple: 3 } });
	const filters = [(n) => n > 1, (n) => n > 2];
	export let selected = 1;
	$: selected ??= $cart.quantity;
	$: players = $user?.players ?? [];
	let message = '';
</script>

{#each players as { name }}{name}{$user.name}{/each}
{#each ['a'] as name}{name}{$user && $user.name}{$user?.name}{/each}
{#each [1, 5] as quantity}
	<button
		on:click={() => {
			$cart.quantity += quantity;
			message = 'In cart: ' + $cart.quantity;
		}}>{quantity === $cart.quantity} {selected}</button
	>
{/each}
{#each filters as filter}{$items.filter(filter).length}{/each}
{#each [{ id: 'apple', stock: 2 }] as { id, stock }}{stock}{$inventory.stock[id]}{/each}
{message}
