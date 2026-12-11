import Link from "next/link";

export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="wordmark" aria-label="OpsPilot home">
      <span className="mark" aria-hidden />
      OpsPilot
    </Link>
  );
}
