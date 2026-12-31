<script>
	import Dialog from './Dialog.svelte';
</script>

<Dialog>
	{@const save = 'Save changes?'}
	<p><button on:click={save}>Save</button></p>
	<svelte:fragment slot="footer">
		{@const cancel = 'Cancel?'}
		<button on:click={cancel}>Cancel</button>
	</svelte:fragment>
</Dialog>
