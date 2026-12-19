<script>
	import { createAttachmentKey, fromAction } from 'svelte/attachments';
	import { foo } from './foo.js';
	let { value } = $props();
</script>

<div {@attach fromAction(foo, () => value)} {...{ [createAttachmentKey()]: foo }}></div>
