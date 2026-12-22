import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLanding } from "@/lib/access";
import { docIndex, readDoc } from "@/lib/docs";
import { Card } from "../ui";
import { AdminShell } from "../admin/shell";

export const instant = false; // per-request session check; no useful static shell
export const metadata = { title: "Docs · TradeRight Admin", robots: { index: false, follow: false } };

const HEADING = ["", "text-[28px] font-extrabold tracking-[-0.5px] mb-4", "mt-8 mb-2 text-lg font-extrabold", "mt-6 mb-1 font-bold"];

/** Plain markdown view: headings styled, everything else kept as wrapped text. React escapes all of it. */
function Markdown({ text }: { text: string }) {
  const blocks: { level: number; text: string }[] = [];
  let inFence = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) inFence = !inFence;
    const h = !inFence && /^(#{1,6}) (.*)/.exec(line);
    const last = blocks.at(-1);
    if (h) blocks.push({ level: Math.min(h[1].length, 3), text: h[2] });
    else if (last && last.level === 0) last.text += `\n${line}`;
    else blocks.push({ level: 0, text: line });
  }
  return blocks.map((b, i) => {
    if (b.level === 0) return <div key={i} className="text-sm leading-relaxed whitespace-pre-wrap break-words">{b.text.trim()}</div>;
    const H = `h${b.level}` as "h1" | "h2" | "h3";
    return <H key={i} className={HEADING[b.level]}>{b.text}</H>;
  });
}

export default async function DocsPage({ searchParams }: PageProps<"/docs">) {
  // admin-only, gated the same way as every /admin page
  await requireLanding("/admin");
  const f = (await searchParams).f;

  if (typeof f === "string") {
    const text = readDoc(f);
    if (text == null) notFound();
    return (
      <AdminShell>
        <p className="mb-4 text-sm"><Link href="/docs" className="underline">← All docs</Link> · <span className="font-mono">{f}</span></p>
        <Card className="bg-white"><Markdown text={text} /></Card>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <h1 className="mb-6 text-[28px] font-extrabold tracking-[-0.5px]">Docs</h1>
      {docIndex().map(([group, docs]) => (
        <section key={group} className="mb-8">
          <h2 className="mb-2 font-mono text-[11px] tracking-[1.5px] text-muted uppercase">{group}</h2>
          <Card className="bg-white">
            <ul className="space-y-3 text-sm">
              {docs.map((d) => (
                <li key={d.file}>
                  <Link href={`/docs?f=${encodeURIComponent(d.file)}`} className="font-semibold underline">{d.title}</Link>
                  <span className="ml-2 font-mono text-[11px] text-muted">{d.file}</span>
                  {d.description && <p className="text-muted">{d.description}</p>}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </AdminShell>
  );
}
