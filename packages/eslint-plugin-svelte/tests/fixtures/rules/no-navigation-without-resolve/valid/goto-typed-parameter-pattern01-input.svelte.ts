import { goto } from '$app/navigation';

declare function localize<T extends string>(items: T[]): { to: T }[];

export function generic<T extends '/home'>({ to }: { to: T }) {
	return goto(to);
}
localize(['/home']).forEach(({ to }) => goto(to));
