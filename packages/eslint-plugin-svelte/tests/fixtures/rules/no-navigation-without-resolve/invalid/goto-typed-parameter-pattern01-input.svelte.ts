import { goto } from '$app/navigation';

type Destination = { to: '/home' | '/about' };

export function visit({ to }: Destination) {
	return goto(to);
}
export function renamed({ to: path }: Destination) {
	return goto(path);
}
export function withDefault({ to }: Destination = { to: '/home' }) {
	return goto(to);
}
export function direct(d: Destination) {
	return goto(d.to);
}
