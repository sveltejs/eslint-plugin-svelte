<script lang="ts">
	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: any } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const labeled = $derived(a.map((row: Row) => ({ ...row, label: row.name })));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const renamed = $derived(b.map(({ id, ...rest }: Row) => ({ ...rest, key: id })));

	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	function rename(name: string) {
		user = { ...user, address: { ...user.address, name, city: user.address.city } };
	}
</script>

{#each labeled as row}{row.label}{/each}
{#each renamed as row}{row.key}{/each}
<button onclick={() => rename('')}>{user.address.city}</button>
