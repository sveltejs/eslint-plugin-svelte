<script>
	import { getContext, setContext } from 'svelte';

	import { createAttachmentKey } from 'svelte/attachments';

	const attrs = {
		[createAttachmentKey()]: () => () => getContext('bus') // error
	};
	const key = createAttachmentKey();
	const nested = { ...{ [key]: () => () => getContext('bus') }, id: 'a' }; // error
	const assigned = {};
	assigned[createAttachmentKey()] = () => () => getContext('bus'); // error
	const write = {
		[createAttachmentKey()]: () => {
			setContext('answer', 42); // error
		}
	};
</script>

<p {...attrs}>Text</p>
<p {...nested}>Text</p>
<p {...assigned}>Text</p>
<p {...write}>Text</p>
