/** Whether a nav href is the current page. In-page anchors are never "current". */
export function isActiveHref(pathname: string | null, href: string) {
  if (!pathname || href.includes("#")) return false;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
