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
	const copies = users.map((user) => {
		const copy = user;
		return copy;
	});
	copies[0].name = 'foo';
	groups.forEach((group) => {
		const alias = group;
		// Another function returns it.
		const get = () => alias;
		get().name = 'foo';
	});
	let last;
	posts.forEach((post) => {
		last = post;
	});
	last.name = 'foo';
</script>

<p>{users.length} {groups.length} {posts.length}</p>
