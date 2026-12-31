<script>
  export let variant;
  export let name;
</script>

<!-- `{variant}` can be any class, and `{name}` can be any ID -->
<p class="empty {variant}">Text</p>
<b class="bold {variant}">Bold</b>
<b class="notice">Notice</b>
<i id={name}>Icon</i>
<u id="underline">Underline</u>
<h2 class="title" {...$$restProps}>Heading</h2>

<style>
  .notice {
    color: red;
  }

  .bold {
    color: red;
  }

  #underline {
    color: red;
  }

  .title {
    color: red;
  }
</style>
