/**
 * Reader Mode
 * Sequential view of liturgical content using the app-wide language preference
 */

"use client";

import Link from "next/link";
import { LiturgicalBlock as LiturgicalBlockType, Book } from "@/models/types";
import LiturgicalBlock from "./LiturgicalBlock";
import { useLibraryLanguage } from "@/components/LibraryLanguageProvider";

interface ReaderModeProps {
  book: Book;
  blocks: LiturgicalBlockType[];
}

export default function ReaderMode({ book, blocks }: ReaderModeProps) {
  const { language } = useLibraryLanguage();

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-8 sticky top-0 bg-white z-10 pb-4 border-b">
        <h1 className="text-3xl font-bold mb-2">{book.title}</h1>
        <p className="text-gray-600 mb-4">{book.description}</p>

      </div>

      {/* Blocks */}
      <div className="space-y-4">
        {blocks.map((block) => (
          <LiturgicalBlock
            key={block.id}
            block={block}
            language={language}
            displayMode="reader"
            showRole={true}
          />
        ))}
      </div>

      {/* Footer */}
      <div className="mt-12 py-8 border-t text-center text-gray-500 text-sm">
        <p>End of {book.title}</p>
      </div>
    </div>
  );
}
