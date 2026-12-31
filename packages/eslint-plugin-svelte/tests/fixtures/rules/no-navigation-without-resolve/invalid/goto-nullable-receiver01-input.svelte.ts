import { goto } from '$app/navigation';

type Link = { href: '/home' | '/about'; next?: Link };

export function go(link?: Link, other: Link | null = null) {
	goto(link?.href ?? '#');
	goto(link?.next?.href ?? '#');
	goto(other?.href ?? '#');
	if (link) goto(link.href);
}
