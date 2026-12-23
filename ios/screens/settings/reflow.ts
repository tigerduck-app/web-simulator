const LIST_ITEM = /^([-*•]|\(?[0-9a-zA-Z]{1,3}[.)])\s/;

/** The app's LicenseCatalog.reflow: joins the hard-wrapped lines of each paragraph, but not its list items. */
export function reflow(text: string): string {
  return text.replaceAll('\r\n', '\n').trim().split(/\n\s*\n/).map((paragraph) =>
    paragraph.split('\n').map((line) => line.trim()).filter(Boolean).reduce<string[]>((lines, line) => {
      if (!lines.length || LIST_ITEM.test(line)) lines.push(line);
      else lines[lines.length - 1] += ` ${line}`;
      return lines;
    }, []).join('\n')
  ).join('\n\n');
}
