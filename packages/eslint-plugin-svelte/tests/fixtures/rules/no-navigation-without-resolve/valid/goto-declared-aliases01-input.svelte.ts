import { goto } from '$app/navigation';

declare function localize<T>(value: T): T;
declare function localizeAll<T>(values: T): T[];

export function open(plain: { href: string }[]) {
	const link = localize({ href: '/home' } as const);
	const alias = link;
	goto(alias.href);
	const links = localizeAll({ href: '/home' } as const);
	const list = links;
	goto(list[0].href);
	for (const item of links) goto(item.href);
	links.forEach((item) => goto(item.href));
	goto(links.at(0)?.href ?? '');
	const written = [localize({ href: '/home' } as const)];
	goto(written[0].href);
	goto(plain[0].href);
}
