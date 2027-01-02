<script>
	let { stream } = $props();
	let data = $state();

	async function update() {
		let last;
		for await (last of stream) console.log(last);
		data = last;
	}

	$effect(() => {
		update();
	});

	let runs = 0;

	async function read() {
		for await (data of stream) console.log(data);
	}

	$effect(() => {
		const run = ++runs;
		load(stream).then(() => {
			if (run === runs) read();
		});
	});
</script>

{data}
