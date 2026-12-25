import { useRef } from 'react';
import type { MoodleFile } from '../../lib/demo';
import { picturesLater, later } from '../../lib/later';
import { useOverlays } from '../../ui/overlays';
import { Downloads, fileKey, kindOf, type FileRef } from './moodle';

const CodeViewer = later(() => import('./CodeViewer').then((module) => module.default));
const ArchiveBrowser = later(() => import('./ArchiveBrowser').then((module) => module.default));
const FilePreview = later(() => import('./FilePreview').then((module) => module.default));

const BODIES = import.meta.glob('../../../demo/files/*', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
picturesLater(Object.entries(BODIES).flatMap(([path, url]) => (/\.(svg|png)$/.test(path) ? url : [])));
/** Where a file of demo/files is. */
export const bodyUrl = (body: string) => BODIES[`../../../demo/files/${body}`];

const loadText = async (body: string) => (await fetch(bodyUrl(body))).text();
const loadPicture = (body: string) => Object.assign(new Image(), { src: bodyUrl(body) }).decode();

/** Opens a file over the whole screen, once it is read: source code as text, an archive as its list, any other as its picture. */
export function useShowFile(): (file: Pick<MoodleFile, 'name' | 'body' | 'entries'>) => void {
  const { sheet } = useOverlays();
  const reading = useRef(false);
  const read = async (file: Pick<MoodleFile, 'name' | 'body' | 'entries'>) => {
    if (file.entries) {
      await ArchiveBrowser.fetch();
      return <ArchiveBrowser name={file.name} entries={file.entries} />;
    }
    if (kindOf(file.name) === 'other') {
      const [source] = await Promise.all([loadText(file.body!), CodeViewer.fetch()]);
      return <CodeViewer name={file.name} source={source} />;
    }
    await Promise.all([loadPicture(file.body!), FilePreview.fetch()]);
    return <FilePreview name={file.name} body={file.body!} />;
  };
  return (file) => {
    if (reading.current) return;
    reading.current = true;
    void read(file).then((page) => sheet(page, { full: true })).finally(() => (reading.current = false));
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
