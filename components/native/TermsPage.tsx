// The terms of service page: the approved terms rendered as a document.
import { LegalDoc } from "./legal-doc";
import type { NativeRouteProps } from "./registry";

export default function TermsPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
