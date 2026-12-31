import { goto } from '$app/navigation';
export function go({ next = '/home' } = {}, last = '/home') {
	goto(next ?? '');
	goto(last ?? '');
}
