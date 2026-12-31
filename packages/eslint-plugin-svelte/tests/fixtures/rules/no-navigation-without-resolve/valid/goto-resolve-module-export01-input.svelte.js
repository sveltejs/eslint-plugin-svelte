import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import * as paths from '$app/paths';

export let urls = paths;
let route = resolve;
export { route };

export function go() {
	goto(urls.resolve('/'));
	goto(route('/'));
}
