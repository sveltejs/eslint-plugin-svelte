<script module>
	import { fromAction } from 'svelte/attachments';
	/** @type {import('svelte/action').Action} */
	function foo() {}
</script>

<div {@attach fromAction(foo)}></div>
