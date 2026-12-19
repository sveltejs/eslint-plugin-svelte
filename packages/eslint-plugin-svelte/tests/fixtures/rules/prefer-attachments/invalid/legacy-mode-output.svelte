<script>
	import { foo } from './foo.js';
	import { fromAction } from 'svelte/attachments';
	export let value;
</script>

<div {@attach fromAction(foo)}></div>
<div use:foo={value}></div>
