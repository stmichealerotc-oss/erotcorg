"use client";

import { useState } from "react";
import Link from "next/link";
import { useLibraryLanguage } from "@/components/LibraryLanguageProvider";

const links = [
  { href: "/", label: "Home", hover: "hover:text-blue-600" },
  { href: "/books", label: "Books", hover: "hover:text-blue-600" },
  { href: "/volunteer", label: "Volunteer", hover: "hover:text-green-600" },
  { href: "/login", label: "Admin", hover: "hover:text-amber-700" },
];

export function LibraryHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { language, setLanguage } = useLibraryLanguage();

  const handleLanguageChange = (value: string) => {
    if (value === "gez" || value === "ti" || value === "en") {
      setLanguage(value);
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b bg-white">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:py-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="whitespace-nowrap text-base font-bold text-amber-900 sm:text-2xl">
            ✝️ Orthodox Library
          </Link>

          <div className="flex items-center gap-1 sm:gap-4">
            <nav aria-label="Main navigation" className="hidden space-x-6 md:flex">
              {links.map(link => (
                <Link key={link.href} href={link.href} className={`text-gray-700 ${link.hover}`}>
                  {link.label}
                </Link>
              ))}
            </nav>

            <label>
              <span className="sr-only">Reading language</span>
              <select
                aria-label="Reading language"
                value={language}
                onChange={event => handleLanguageChange(event.target.value)}
                className="w-[72px] rounded-md border border-gray-300 bg-white px-1 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-amber-600 sm:w-auto sm:px-2 sm:text-sm"
              >
                <option value="gez">Ge&apos;ez</option>
                <option value="ti">Tigrinya</option>
                <option value="en">English</option>
              </select>
            </label>

            <button
              type="button"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-controls="library-mobile-nav"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(open => !open)}
              className="inline-flex items-center justify-center rounded-md p-1.5 text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-600 md:hidden"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
                {menuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      <nav
        id="library-mobile-nav"
        aria-label="Mobile navigation"
        className={`${menuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-t bg-white px-4 py-3 shadow-md md:hidden`}
      >
        {links.map(link => (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setMenuOpen(false)}
            className={`rounded-md px-3 py-2 text-gray-700 hover:bg-gray-50 ${link.hover}`}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
