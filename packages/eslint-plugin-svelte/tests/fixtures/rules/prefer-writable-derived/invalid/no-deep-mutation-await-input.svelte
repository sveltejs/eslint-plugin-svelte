<script>
	const { data } = $props();
	let promise = $state(data.promise);
	$effect(() => {
		promise = data.promise;
	});
	let request = $state(data.request);
	$effect(() => {
		request = data.request;
	});
	let answer = $state(data.answer);
	$effect(() => {
		answer = data.answer;
	});
	let failed = $state(data.failed);
	$effect(() => {
		failed = data.failed;
	});
</script>

{#await promise}...{:then { name }}{name}{/await}
{#await request.promise then value}<p title={value.name}>{value.name}</p>{/await}
{#await answer}...{/await}
{#await failed catch error}{error.message}{/await}
