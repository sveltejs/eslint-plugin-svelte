import { goto } from '$app/navigation';

type Destination = { href: '/home' | '/about' };
declare const map: Record<string, Destination>;

export function open(data: Destination, links: Destination[], index: number) {
	const link = data;
	goto(link.href);
	const again = link;
	goto(again.href);
	const { href } = link;
	goto(href);
	for (const item of links) goto(item.href);
	for (const { href: url } of links) goto(url);
	goto(links[0].href);
	goto(links[index].href);
	goto(links.at(-1)?.href ?? '');
	goto(links.find((item) => item.href)?.href ?? '');
	links.forEach((item) => goto(item.href));
	links.filter((item) => item.href).forEach((item) => goto(item.href));
	const list = links;
	goto(list[0].href);
	goto(map.home.href);
}
