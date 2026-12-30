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
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	let tags = $state(data.tags);
	$effect(() => {
		tags = data.tags;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let selected = $state();
</script>

<select bind:value={selected}>
	{#each users as user, i}
		<option value={i}>{user.name}</option>
	{/each}
	{#each groups as group}
		<option>Group: {group.name}</option>
	{/each}
	{#each teams as team}
		<!-- prettier-ignore -->
		<option> {team.name} </option>
	{/each}
	{#each posts as post}
		<option>{@html post.name}</option>
	{/each}
	{#each tags as tag}
		<option value="tag-{tag.id}">x</option>
	{/each}
	{#each items as value}
		<option value="x" title={value.name}>{value.name}</option>
	{/each}
</select>
