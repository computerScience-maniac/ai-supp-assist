import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Renders Markdown (headings, lists, tables, bold) with the app's styles.
 * Raw HTML is never rendered, so model output and documents can't inject markup.
 *
 * Citation markers like "[2]" become small numbered badges.
 */
export function Markdown({ text, compact = false }: { text: string; compact?: boolean }) {
  // Turn "[2]" into a link "[2](#source-2)" so the `a` component below can draw it as a badge.
  const withMarkers = text.replace(/\[(\d+)\](?!\()/g, "[$1](#source-$1)");

  return (
    <div className={compact ? "space-y-1.5 text-sm" : "space-y-2.5 leading-relaxed"}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={compact ? compactComponents : components}>
        {withMarkers}
      </ReactMarkdown>
    </div>
  );
}

export function SourceMarker({ number }: { number: number }) {
  return (
    <sup className="ml-0.5 inline-flex size-4 items-center justify-center rounded bg-zinc-200 text-[10px] font-semibold not-italic text-zinc-700">
      {number}
    </sup>
  );
}

const components: Components = {
  p: ({ children }) => <p>{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-zinc-900">{children}</strong>,
  h1: ({ children }) => <p className="font-semibold text-zinc-900">{children}</p>,
  h2: ({ children }) => <p className="font-semibold text-zinc-900">{children}</p>,
  h3: ({ children }) => <p className="font-semibold text-zinc-900">{children}</p>,
  h4: ({ children }) => <p className="font-semibold text-zinc-900">{children}</p>,
  a: ({ href, children }) => {
    const marker = href?.match(/^#source-(\d+)$/);
    if (marker) return <SourceMarker number={Number(marker[1])} />;
    // Plain text for any other link: we never send customers to model-written URLs.
    return <span className="underline">{children}</span>;
  },
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-zinc-300 px-2 py-1 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-zinc-200 px-2 py-1">{children}</td>,
  code: ({ children }) => <code className="rounded bg-zinc-100 px-1 text-[0.9em]">{children}</code>,
};

/** Smaller headings, for document passages shown under an answer. */
const compactComponents: Components = {
  ...components,
  h1: ({ children }) => <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{children}</p>,
  h2: ({ children }) => <p className="font-semibold text-zinc-800">{children}</p>,
  h3: ({ children }) => <p className="font-semibold text-zinc-800">{children}</p>,
};
