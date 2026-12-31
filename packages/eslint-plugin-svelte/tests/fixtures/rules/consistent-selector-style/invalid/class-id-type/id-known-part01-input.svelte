<script>
  export let name;
</script>

<!-- A spread or another partly known ID does not hide these IDs -->
<p id="message" {...$$restProps}>Text</p>
<b id={`item-${name}`}>Text</b>

<style>
  #message {
    color: red;
  }

  #item-one {
    color: red;
  }
</style>
