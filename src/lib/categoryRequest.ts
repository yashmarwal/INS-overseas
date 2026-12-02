// A small hand-off: a link or banner elsewhere on the site asks the Products page to open one category (for example the
// seasonal "See our Christmas ornaments" button). The Products page reads the request once its products have loaded, and
// ignores it when the category is unknown or has no products.
export const CATEGORY_REQUEST_EVENT = "ins:category-request";
const KEY = "ins_category_request";
let fallback: string | null = null; // used when sessionStorage is blocked

export function requestCategory(id: string): void {
  try { sessionStorage.setItem(KEY, id); } catch { fallback = id; }
  window.dispatchEvent(new Event(CATEGORY_REQUEST_EVENT));
}

/** The pending request, once; null when there is none. */
export function takeCategoryRequest(): string | null {
  let v = fallback;
  fallback = null;
  try { v = sessionStorage.getItem(KEY) ?? v; sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  return v;
}
