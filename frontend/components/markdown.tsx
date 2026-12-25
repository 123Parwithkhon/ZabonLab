import ReactMarkdown from "react-markdown";

/** Текст урока. HTML внутри не выполняется, поэтому преподаватель не может вставить чужой скрипт. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="grid max-w-3xl grid-cols-1 gap-4 break-words [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_h2]:mt-4 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:text-xl [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6">
      <ReactMarkdown components={{ h1: "h2", img: () => null }}>{children}</ReactMarkdown>
    </div>
  );
}
