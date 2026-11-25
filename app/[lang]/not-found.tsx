import { NotFoundView } from "@/components/not-found";
import { getLocale } from "@/i18n";

// A page under /gl, /es or /en called notFound() (a missing book, say).
export default async function NotFound() {
  return <NotFoundView locale={await getLocale()} />;
}
