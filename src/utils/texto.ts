/** Converte HTML bruto (ex.: '<p>texto</p>') em texto puro, sem renderizar HTML. */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return "";
  let text: string;
  if (typeof DOMParser !== "undefined") {
    // Documento inerte: não executa scripts nem carrega recursos.
    const doc = new DOMParser().parseFromString(
      html.replace(/<\/(p|div|li|h[1-6]|br)>|<br\s*\/?>/gi, " "),
      "text/html",
    );
    text = doc.body.textContent ?? "";
  } else {
    text = html
      .replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;|&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
  }
  return text.replace(/\s+/g, " ").trim();
}

export function previewText(html: string | null | undefined, max = 120): string | null {
  const clean = htmlToPlainText(html);
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
