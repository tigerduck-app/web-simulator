import { lazy, Suspense } from 'react';
import type { MoodleFile } from '../../lib/demo';
import { useOverlays } from '../../ui/overlays';
import { Downloads, fileKey, kindOf, type FileRef } from './moodle';

const CodeViewer = lazy(() => import('./CodeViewer'));
const ArchiveBrowser = lazy(() => import('./ArchiveBrowser'));
const FilePreview = lazy(() => import('./FilePreview'));

const BODIES = import.meta.glob('../../../demo/files/*', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
/** Where a file of demo/files is, which is only loaded when it is shown. */
export const bodyUrl = (body: string) => BODIES[`../../../demo/files/${body}`];

/** Opens a file over the whole screen: source code as text, an archive as its list, any other as its picture. */
export function useShowFile(): (file: Pick<MoodleFile, 'name' | 'body' | 'entries'>) => void {
  const { sheet } = useOverlays();
  return (file) => {
    const kind = kindOf(file.name);
    const page = file.entries ? (
      <ArchiveBrowser name={file.name} entries={file.entries} />
    ) : kind === 'other' ? (
      <CodeViewer name={file.name} body={file.body!} />
    ) : (
      <FilePreview name={file.name} body={file.body!} />
    );
    sheet(<Suspense>{page}</Suspense>, { full: true });
  };
}

/** The files the student has downloaded, and a tap on one: it downloads, then opens. */
export function useFiles() {
  const [downloads, setDownloads] = Downloads.useValue();
  const show = useShowFile();
  const download = (item: FileRef) => setDownloads((all) => new Set(all).add(fileKey(item)));
  return {
    has: (item: FileRef) => downloads.has(fileKey(item)),
    download,
    open: (item: FileRef) => {
      download(item);
      show(item.file);
    },
  };
}
