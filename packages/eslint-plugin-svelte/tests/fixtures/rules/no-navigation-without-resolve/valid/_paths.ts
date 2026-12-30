export const HOME = '/home';
export const NESTED = { about: '/about' } as const;
export enum Routes {
	Home = '/home'
}
export function identity<T>(value: T): T {
	return value;
}
export const HELPED = identity('/home');
