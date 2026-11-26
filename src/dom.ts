/** Small typed DOM helpers. */

export type ElementType<T extends Element> = { new (): T; prototype: T };

/** The element with this id, checked to be of the expected type; a missing element is a bug, so it throws. */
export function must<T extends Element>(id: string, type: ElementType<T>): T {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw new Error(`#${id} is missing or is not a ${type.name}`);
  return node;
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
