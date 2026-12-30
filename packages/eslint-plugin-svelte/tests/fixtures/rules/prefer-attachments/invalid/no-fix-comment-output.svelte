<script>
	import { fromAction } from 'svelte/attachments';
	import { foo } from './foo.js';
	let { value } = $props();
</script>

<div use:foo={/* comment */ value}></div>
<div use:foo={/* comment */ (value)}></div>
<div use:foo={(value /* comment */)}></div>
<div use:foo={(
	// comment
	value
)}></div>
<div {@attach fromAction(foo, () => value)}></div>
