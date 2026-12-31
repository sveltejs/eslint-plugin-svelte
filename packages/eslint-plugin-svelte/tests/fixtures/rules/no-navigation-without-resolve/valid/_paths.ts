export const HOME = '/home';
export const NESTED = { about: '/about' } as const;
export enum Routes {
	Home = '/home'
}
export function identity<T>(value: T): T {
	return value;
}
export const HELPED = identity('/home');
export const SATISFIED = { home: '/home', nested: { about: '/about' } } as const satisfies Record<
	string,
	unknown
>;
export const HELPED_SATISFIED = identity({ home: '/home' } as const) satisfies Record<
	string,
	string
>;
