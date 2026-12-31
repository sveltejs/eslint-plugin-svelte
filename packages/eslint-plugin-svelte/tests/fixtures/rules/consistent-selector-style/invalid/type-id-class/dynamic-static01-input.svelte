<script>
  const id = "link-one";
  const name = "bold";
</script>

<a {id}>Click me!</a>

<b class="{name} text">Text</b>

<i id={id + "-text"}>Text</i>

<style>
  .bold {
    color: red;
  }

  #link-one-text {
    color: red;
  }
</style>
