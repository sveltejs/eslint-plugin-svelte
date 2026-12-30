import { goto } from '$app/navigation';
import { page } from '$app/state';
import { resolve } from '$app/paths';
export function go() {
	goto(new URL(resolve('/home'), window.location.origin));
	goto(new URL(resolve('/home'), location.href).href);
	goto(new URL(resolve('/home'), location));
	goto(new URL(resolve('/home'), window.location).toString());
	goto(new URL(resolve('/home'), page.url).pathname);
	goto(new URL(resolve('/home') + '?a=1', page.url).pathname);
	const url = new URL(resolve('/home'), page.url);
	goto(url.pathname);
	goto(url.pathname + url.search);
	const { pathname } = url;
	goto(pathname);
	const { origin } = window.location;
	goto(new URL(resolve('/home'), origin));
	goto(url.toJSON());
	goto(new URL(resolve('/home'), `${location.origin}`));
	const { url: current } = page;
	goto(new URL(resolve('/home'), current));
	goto(new URL(resolve('/home'), current).pathname);
}
