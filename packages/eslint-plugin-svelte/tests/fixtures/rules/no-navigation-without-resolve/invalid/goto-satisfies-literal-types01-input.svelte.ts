import { goto } from '$app/navigation';
import { SATISFIED } from './_paths';

export function go() {
	goto(SATISFIED.home);
	goto(SATISFIED.nested.about);
}
