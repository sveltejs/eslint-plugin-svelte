<script>
  export let n;
  const id = `link-${n}`;
</script>

<a {id}>Click me!</a>

<a>Click me again!</a>

<style>
  #link-one {
    color: red;
  }
</style>
