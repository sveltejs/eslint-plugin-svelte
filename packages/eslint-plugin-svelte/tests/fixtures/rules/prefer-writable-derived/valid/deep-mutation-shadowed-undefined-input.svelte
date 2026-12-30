<script>
	const { data } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	function print(undefined) {
		return JSON.stringify(user, undefined);
	}
</script>

<p>{print((key, value) => ((value.done = true), value))}</p>
