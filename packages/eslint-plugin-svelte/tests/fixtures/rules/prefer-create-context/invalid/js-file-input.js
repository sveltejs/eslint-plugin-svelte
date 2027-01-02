import { getContext } from 'svelte';

export const getUser = () => getContext('user');
