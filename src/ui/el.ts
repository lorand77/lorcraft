// Short way to make page elements.
export type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e;
}
