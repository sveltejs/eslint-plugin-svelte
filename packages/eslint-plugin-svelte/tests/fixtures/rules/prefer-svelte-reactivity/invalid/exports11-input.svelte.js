const Class = globalThis.weak ? Map : Set;

// Each class has its own message.
export const instance = new Class();

export const same = new (globalThis.weak ? Map : Map)();
