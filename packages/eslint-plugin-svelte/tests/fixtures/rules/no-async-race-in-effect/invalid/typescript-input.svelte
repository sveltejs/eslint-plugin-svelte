<script lang="ts">
	import type { User } from './types';

	let { id }: { id: string } = $props();
	let user = $state<User>();

	$effect(() => {
		load(id).then((result: unknown) => {
			if (!(result as User).name) return;
			user = result as User;
		});
	});
</script>

{user?.name}
