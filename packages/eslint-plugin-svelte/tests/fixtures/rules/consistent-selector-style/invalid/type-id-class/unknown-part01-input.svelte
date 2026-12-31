<script>
  export let variant;
</script>

<!-- The unknown part only matters for the selectors that it can change -->
<p class="empty {variant}" id="item-{variant}">Text</p>
<h2 id="heading">Heading</h2>
<b id={`text-${variant}`}>Bold</b>

<style>
  .empty {
    color: red;
  }

  #heading {
    color: red;
  }

  #item-one {
    color: red;
  }
</style>
