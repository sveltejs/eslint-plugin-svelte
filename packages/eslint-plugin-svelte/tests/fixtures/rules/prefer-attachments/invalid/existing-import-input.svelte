<script>
	import { createAttachmentKey } from 'svelte/attachments';
	import { foo } from './foo.js';
	let { value } = $props();
</script>

<div use:foo={value} {...{ [createAttachmentKey()]: foo }}></div>
