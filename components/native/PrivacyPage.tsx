// The privacy policy page: the approved policy rendered as a document.
import { LegalDoc } from "./legal-doc";
import type { NativeRouteProps } from "./registry";

export default function PrivacyPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
