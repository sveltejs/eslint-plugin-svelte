import type { AssetPath } from '$app/types';
import type * as Paths from '$app/types';
import type Route from './route';
import { type Link, helper } from './types';
import { asset, resolve } from '$app/paths';
import * as paths from '$app/paths';
import { goto } from '$app/navigation';

const AssetPath = asset;
const Paths = paths;
const Route = resolve;
const Link = resolve;

export function go(guide: AssetPath) {
	goto(AssetPath(guide));
	goto(Paths.resolve('/a'));
	goto(Route('/a'));
	goto(Link('/a'));
	helper();
}
