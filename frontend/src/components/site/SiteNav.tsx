"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "../Wordmark";

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="site-nav" data-scrolled={scrolled}>
      <div className="wrap">
        <Wordmark />
        <nav className="site-links" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#tools">Tools</a>
          <a href="#research">Research</a>
          <a href="https://github.com/nilaysrivastava/opspilot" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
        <Link href="/console" className="btn btn-solid btn-sm" style={{ marginLeft: "auto" }}>
          Open the console
        </Link>
      </div>
    </header>
  );
}
