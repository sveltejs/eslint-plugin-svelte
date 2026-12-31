<script>
	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const labeled = $derived(a.map((row) => ({ ...row, label: row.name })));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const renamed = $derived(b.map(({ id, ...rest }) => ({ ...rest, key: id })));

	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	function rename(name) {
		user = { ...user, address: { ...user.address, name, city: user.address.city } };
	}
</script>

{#each labeled as row}{row.label}{/each}
{#each renamed as row}{row.key}{/each}
<button onclick={() => rename('')}>{user.address.city}</button>
