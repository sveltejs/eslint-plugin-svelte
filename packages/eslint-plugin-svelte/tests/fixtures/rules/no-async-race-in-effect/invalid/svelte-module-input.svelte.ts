export function useUser(getId: () => string) {
	const id = $derived(getId());
	let data = $state<unknown>();

	$effect(() => {
		load(id).then((result) => {
			data = result;
		});
	});

	return {
		get data() {
			return data;
		}
	};
}
