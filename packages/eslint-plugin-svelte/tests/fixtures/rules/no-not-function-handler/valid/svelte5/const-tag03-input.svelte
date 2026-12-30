<script>
	import Dialog from './Dialog.svelte';
	function report(error) {
		console.error(error);
	}
	let { rows } = $props();
</script>

<svelte:boundary onerror={report}>
	{@const report = { total: rows.length }}
	{report.total}
</svelte:boundary>
<Dialog onclose={report} on:close={report}>
	{@const report = { total: rows.length }}
	{report.total}
</Dialog>
