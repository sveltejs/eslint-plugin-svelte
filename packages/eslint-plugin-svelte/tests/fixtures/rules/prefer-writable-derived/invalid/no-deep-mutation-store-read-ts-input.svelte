<script lang="ts">
	import { writable } from 'svelte/store';
	const { data }: { data: any } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	const picked = writable();
	const total = writable(0);
	const update = () => ($total = items.length + 1);
</script>

<button onclick={update}>{$picked === user} {$total}</button>
