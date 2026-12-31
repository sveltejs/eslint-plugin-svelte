import { goto } from '$app/navigation';

declare function localize<T>(value: T): T | undefined;

export function go(link?: { href: string }) {
	goto(link?.href ?? '#');
	goto(localize({ href: '/home' } as const)?.href ?? '#');
}
