<script module>
	import { fromAction } from 'svelte/attachments';
	const foo = () => {};
</script>

<div {@attach fromAction(foo)}></div>
