<script lang="ts">
	import { asset as Asset, resolve as Resolve } from '$app/paths';
	import * as Paths from '$app/paths';

	type Asset = Parameters<typeof Asset>[0];
	interface Resolve {
		path: string;
	}
	type Paths = typeof Paths;

	// The type is declared before the value.
	type Route = string;
	const Route = Resolve;
	type File = string;
	const { asset: File } = Paths;
	interface Ns {
		path: string;
	}
	const Ns = Paths;

	const guide: Asset = '/guide.pdf';
</script>

<a href={Asset(guide)}>Guide</a>
<a href={Resolve('/a')}>A</a>
<a href={Paths.resolve('/a')}>A</a>
<a href={Route('/a')}>A</a>
<a href={File('/guide.pdf')}>Guide</a>
<a href={Ns.resolve('/a')}>A</a>
