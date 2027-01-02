export function log(getValue) {
	$effect(() => {
		console.log(getValue());
	});
}
