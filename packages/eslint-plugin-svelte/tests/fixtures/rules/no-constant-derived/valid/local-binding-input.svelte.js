export function withParameter($derived) {
	return $derived(0);
}

export function withVariable(create) {
	const $derived = create();
	return () => $derived(() => 1);
}
