/** next/link on top of ../location. */
import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";
import { go, hrefFor, isInside } from "../location";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; replace?: boolean; scroll?: boolean; prefetch?: boolean | null; ref?: Ref<HTMLAnchorElement> };
export default function Link({ href, replace, scroll, prefetch: _p, onClick, ...rest }: Props) {
  const inside = isInside(href);
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (!inside || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === "_blank") return;
    e.preventDefault();
    go(href, { replace, scroll });
  };
  return <a {...rest} href={inside ? hrefFor(href) : href} onClick={click} />;
}
