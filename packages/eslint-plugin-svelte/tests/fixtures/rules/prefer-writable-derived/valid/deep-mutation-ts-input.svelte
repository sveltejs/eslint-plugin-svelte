<script lang="ts">
	const { data }: { data: any } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});

	let c = $state(data.c);
	$effect(() => {
		c = data.c;
	});

	let d = $state(data.d);
	$effect(() => {
		d = data.d;
	});

	(a as { name: string }).name = 'foo';
	b!.items!.push(1);
	const row = c satisfies unknown;
	row.name = 'foo';
	class Box {
		constructor(private value: any = d) {}
		rename() {
			this.value.name = 'foo';
		}
	}
	new Box().rename();
</script>
