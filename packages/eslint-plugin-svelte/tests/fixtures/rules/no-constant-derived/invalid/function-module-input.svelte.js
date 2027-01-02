let count = $state(0);
const increment = $derived(() => count++);
const exported = $derived(() => count);
const inObject = $derived(() => count);
const converted = $derived(() => count);

export function getHandler() {
	return increment;
}

export function getObject() {
	return { inObject, text: `${converted}` };
}

export { exported };
