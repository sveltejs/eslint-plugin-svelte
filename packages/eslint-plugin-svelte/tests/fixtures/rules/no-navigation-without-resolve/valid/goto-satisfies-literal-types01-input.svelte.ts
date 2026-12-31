import { goto } from '$app/navigation';
import { HELPED_SATISFIED } from './_paths';

export function go() {
	goto(HELPED_SATISFIED.home);
}
