import { Compass } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card empty" style={{ padding: 48 }}>
      <Compass size={32} aria-hidden />
      <h1>Page not found</h1>
      <Link href="/" className="btn btn-primary">Back to the console</Link>
    </div>
  );
}
