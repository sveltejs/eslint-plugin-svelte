<script>
	const { data } = $props();
	let users = $state(data.users);
	$effect(() => {
		users = data.users;
	});
	let groups = $state(data.groups);
	$effect(() => {
		groups = data.groups;
	});
	let teams = $state(data.teams);
	$effect(() => {
		teams = data.teams;
	});
	let selected = $state();
	const props = { class: 'a' };
	const rename = () => (selected.name = 'foo');
</script>

<select bind:value={selected} onchange={rename}>
	{#each users as user}
		<option {...props}>{user}</option>
	{/each}
	{#each groups as value}
		<option {value}>{value.name}</option>
	{/each}
	{#each teams as team}
		<option value={team}>{team.name}</option>
	{/each}
</select>
