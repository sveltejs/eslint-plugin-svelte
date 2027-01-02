<script lang="ts">
	import { getContext, setContext, onMount } from 'svelte';

	(getContext as any)('a') as string;
	getContext<string>('b')!;
	const handler = (() => {
		(setContext as any)('c', 1); // error
		getContext<string>('d')!; // error
	}) satisfies () => void;
	onMount(handler as any);
	onMount((() => {
		handler!();
		getContext<string>('e'); // error
	}) as () => void);

	function overloaded(value: string): void;
	function overloaded(value: number): void;
	function overloaded(value: unknown) {
		getContext(value); // error
	}
	setTimeout(() => overloaded(1));
</script>
