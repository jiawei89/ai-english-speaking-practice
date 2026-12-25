// The refund policy page: the approved policy rendered as a document.
import { LegalDoc } from "./legal-doc";
import type { NativeRouteProps } from "./registry";

export default function RefundPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
