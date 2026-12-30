import { goto } from '$app/navigation';
import { page } from '$app/state';

export function go(location, id) {
	goto(new URL('/home', location.origin));
	goto(new URL('/home', window.location.origin + '.example.com'));
	goto(new URL('/home', `${window.location.origin}${id}`));
	goto(new URL('/home', id).pathname + id);
	goto(new URL(page.url).pathname);
	goto(new URL('?a=1', page.url).href + '&b=/home');
	goto(new URL(id, page.url).pathname);
	const url = new URL('/home', page.url);
	url.pathname = id;
	goto(url.pathname);
}
