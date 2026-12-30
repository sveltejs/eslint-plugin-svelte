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
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	let teams = $state(data.teams);
	$effect(() => {
		teams = data.teams;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	const names = $derived(
		users.map((user) => {
			const { name } = user;
			return name;
		})
	);
	const labels = $derived(
		groups.map((group) => {
			let label;
			label = group.name;
			return label;
		})
	);
	const tags = $derived(
		posts.map((post) => {
			for (const tag of post.tags) {
				if (tag.main) return tag;
			}
			return null;
		})
	);
	const leads = $derived(
		teams.map((team) => {
			const { lead = team.owner } = data;
			return lead;
		})
	);
	const longest = $derived(
		items.reduce((a, b) => {
			const result = a.size > b.size ? a : b;
			return result;
		})
	);
</script>

<p>{names.join(', ')} {labels.length} {tags.length} {leads.length} {longest.size}</p>
