import type { AssetPath } from '$app/types';
import { type Link, local } from './types';
import { resolve } from '$app/paths';
import { goto } from '$app/navigation';

const AssetPath = local;
let Link = resolve;
Link = local;

export function go(guide: AssetPath) {
	goto(AssetPath(guide));
	goto(Link('/a'));
}
