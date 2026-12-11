import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";

export default function NotFound() {
  return (
    <main className="wrap" style={{ padding: "48px 28px" }}>
      <Wordmark />
      <h1 className="serif" style={{ fontSize: "clamp(48px,7vw,88px)", marginTop: 80, letterSpacing: "-0.02em" }}>
        Nothing here.
      </h1>
      <p className="muted" style={{ marginTop: 14 }}>That page doesn&apos;t exist, or it moved.</p>
      <div className="hero-cta">
        <Link href="/" className="btn btn-solid">
          Home
        </Link>
        <Link href="/console" className="btn">
          Open the console
        </Link>
      </div>
    </main>
  );
}
