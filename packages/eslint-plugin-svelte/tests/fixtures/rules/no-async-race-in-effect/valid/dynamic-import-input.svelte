<script>
	let { open } = $props();
	let Dialog = $state();

	$effect(() => {
		if (!open) return;
		import('./Dialog.svelte').then((module) => {
			Dialog = module.default;
		});
	});

	async function loadDialog() {
		Dialog = (await import('./Dialog.svelte')).default;
	}

	$effect(() => {
		if (open) loadDialog();
	});
</script>

<Dialog />
