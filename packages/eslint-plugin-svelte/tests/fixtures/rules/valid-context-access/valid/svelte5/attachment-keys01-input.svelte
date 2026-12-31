<script>
	import { getContext } from 'svelte';

	import { createAttachmentKey } from 'svelte/attachments';

	const attrs = {
		[createAttachmentKey()]: () => {
			getContext('bus').connect();
		}
	};
	const unknown = {
		[getContext('key')]: () => () => getContext('bus')
	};
</script>

<p {...attrs} {...unknown}>Text</p>
