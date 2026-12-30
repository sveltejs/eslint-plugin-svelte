<script>
	const { data } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});
	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});
	const profile = user.profile ?? user.defaultProfile;
	profile.name = 'foo';
	const pair = $derived([a, b]);
	pair[0].name = 'foo';
</script>

<p>{user.name} {a.name} {b.name}</p>
