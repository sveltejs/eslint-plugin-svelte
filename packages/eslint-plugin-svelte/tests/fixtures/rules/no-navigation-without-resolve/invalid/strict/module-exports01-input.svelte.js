import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

export let home = resolve('/home');
let about = resolve('/about');
export { about };

export function set(value) {
	home = value;
	about = value;
}

export function go() {
	goto(home);
	goto(about);
}
