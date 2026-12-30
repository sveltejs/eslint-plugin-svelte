<script>
	let open = false;
	const log = () => console.log(open);
</script>

<details bind:open on:toggle={log}></details>
