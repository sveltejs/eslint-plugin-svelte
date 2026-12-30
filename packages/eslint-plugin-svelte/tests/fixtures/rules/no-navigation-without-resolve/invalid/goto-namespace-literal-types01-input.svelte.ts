import { goto } from '$app/navigation';
import * as routes from './_paths';
import { HOME, Routes } from './_paths';

export function go() {
	goto(routes.HOME);
	goto(HOME);
	goto(routes.NESTED.about);
	goto(Routes.Home);
	goto(routes.Routes.Home);
}
