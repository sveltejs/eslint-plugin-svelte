<script>
	import { getContext, setContext } from 'svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import { Tween } from 'svelte/motion';
	import { fromStore, readable } from 'svelte/store';
	import { fade } from 'svelte/transition';

	const state = fromStore(readable(1, () => () => getContext('a')));
	const tween = new Tween(state.current, { easing: () => getContext('b') });
	const attrs = { [createAttachmentKey()]: () => () => getContext('c') };

	// These work during the initialization, unless the compiler option `experimental.async` is set.
	let { theme = setContext('theme', 'light') } = $props();
	const { mode = setContext('mode', 'light') } = $derived({});
	const value = $derived(setContext('value', theme));
	$effect.pre(() => {
		setContext('pre', theme);
	});
	let text = $state('');
</script>

<svelte:boundary onerror={() => getContext('d')}>
	<p {...attrs} {@attach () => () => getContext('e')} out:fade={getContext('f')}>{mode}{value}</p>
</svelte:boundary>
<input bind:value={() => text, (v) => (text = v + getContext('g'))} />
{tween.current}
