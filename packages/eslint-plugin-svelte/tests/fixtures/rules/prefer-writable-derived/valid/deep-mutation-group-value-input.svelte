<script>
	const { data } = $props();
	let users = $state(data.users);
	$effect(() => {
		users = data.users;
	});
	let value = $state(data.value);
	$effect(() => {
		value = data.value;
	});
	let selected = $state();
	let group = $state([]);
	const rename = () => ((selected.name = 'foo'), (group[0].name = 'foo'));
</script>

{#each users as user}
	<input type="radio" value={user} bind:group={selected} onchange={rename} />
{/each}
<input type="checkbox" {value} bind:group onchange={rename} />
