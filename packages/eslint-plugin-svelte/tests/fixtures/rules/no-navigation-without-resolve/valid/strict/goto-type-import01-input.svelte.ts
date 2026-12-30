import { goto } from '$app/navigation';
import type { Home } from './types';
import { type About, helper } from './types';
import type * as Links from './types';
import { resolve } from '$app/paths';
const Home = resolve('/home');
const About = resolve('/home');
const Links = { home: resolve('/home') };

export function go(home: Home, about: About) {
	goto(Home);
	goto(About);
	goto(Links.home);
	helper(home, about);
}
