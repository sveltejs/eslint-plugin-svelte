import { goto } from '$app/navigation';
import * as routes from './_paths';

export function go() {
	goto(routes.HELPED);
	goto(routes.identity('/home'));
}
