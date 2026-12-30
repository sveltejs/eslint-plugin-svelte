import { goto } from '$app/navigation';
import type { Home } from './types';
import { type About, helper } from './types';
import type * as Links from './types';
const Home = '/home';
const About = '/home';
const Links = { home: '/home' };

export function go(home: Home, about: About) {
	goto(Home);
	goto(About);
	goto(Links.home);
	helper(home, about);
}
