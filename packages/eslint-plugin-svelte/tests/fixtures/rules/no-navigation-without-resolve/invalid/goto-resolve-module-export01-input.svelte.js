import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

export let route = resolve;
export function setRoute(value) {
	route = value;
}

export function go() {
	goto(route('/'));
}
