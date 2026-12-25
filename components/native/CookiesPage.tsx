// The cookie policy page: the approved policy rendered as a document.
import { LegalDoc } from "./legal-doc";
import type { NativeRouteProps } from "./registry";

export default function CookiesPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
