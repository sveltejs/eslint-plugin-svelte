import { goto } from '$app/navigation';
import { page } from '$app/state';
export function go() {
	goto(new URL('/home', window.location.origin));
	goto(new URL('/home', location.href).href);
	goto(new URL('/home', location));
	goto(new URL('/home', window.location).toString());
	goto(new URL('/home', page.url).pathname);
	goto(new URL('/home' + '?a=1', page.url).pathname);
	const url = new URL('/home', page.url);
	goto(url.pathname);
	goto(url.pathname + url.search);
	const { pathname } = url;
	goto(pathname);
	const { origin } = window.location;
	goto(new URL('/home', origin));
	goto(url.toJSON());
	goto(new URL('/home', `${location.origin}`));
	const { url: current } = page;
	goto(new URL('/home', current));
	goto(new URL('/home', current).pathname);
}
